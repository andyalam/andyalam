// One job per dedicated worker. The job owns a unique directory until the UI releases its WAV.
importScripts('mixer.js', 'windowed.js');
const engine = makeRenderer(sumTracks, clipGain);

let receive;
let cancel = false,
  started = false;
const guard = () => {
  if (cancel) throw new DOMException('Cancelled', 'AbortError');
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function header(frames) {
  const a = new DataView(new ArrayBuffer(44));
  for (const [k, s] of [
    [0, 'RIFF'],
    [8, 'WAVEfmt '],
    [36, 'data'],
  ])
    Array.from(s).forEach((c, i) => a.setUint8(k + i, c.charCodeAt(0)));
  for (const [k, v] of [
    [4, 36 + frames * 2],
    [16, 16],
    [24, 44100],
    [28, 88200],
    [40, frames * 2],
  ])
    a.setUint32(k, v, true);
  for (const [k, v] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    a.setUint16(k, v, true);
  return a.buffer;
}
async function run(job) {
  const { size, total, delay = 0, baseline = false } = job;
  if (
    !Number.isInteger(total) ||
    total < 1 ||
    total > 44100 * 1800 ||
    ![4096, 16384, 32768, 65536].includes(size)
  )
    throw RangeError('Unsupported export size');
  const root = await navigator.storage.getDirectory();
  const name = job.name || 'tg-export-v1-' + crypto.randomUUID();
  if (!/^tg-export-v1-[0-9a-f-]{36}$/.test(name)) throw Error('Unexpected export name');
  const phases = { read: 0, reads: 0, encode: 0, write: 0, writes: 0 };
  const begun = performance.now();
  const estimate = await navigator.storage.estimate();
  const budget =
    job.lanes?.reduce((n, t) => n + (t.pcm?.byteLength ?? t.sourceLength * 2), 0) ?? job.n * total * 2;
  if ((job.testFree ?? estimate.quota - estimate.usage) < budget + total * 2 + 44)
    throw Error('Not enough temporary storage for sources and WAV');
  guard();
  const dir = await root.getDirectoryHandle(name, { create: true });
  let sink,
    complete = false,
    handles = [];
  try {
    const tracks = job.lanes || engine.fixture(job.voice, job.n, total);
    let scratch = new Int16Array(tracks[0]?.sourceLength !== undefined ? 524288 : 65536);
    for (const [index, t] of tracks.entries()) {
      guard();
      const file = await dir.getFileHandle('lane' + index, { create: true });
      const h = await file.createSyncAccessHandle();
      handles.push(h);
      const length = t.sourceLength ?? t.pcm?.length ?? total;
      for (let at = 0; at < length; at += scratch.length) {
        const count = Math.min(scratch.length, length - at);
        if (t.sourceLength !== undefined) {
          scratch = await new Promise((resolve) => {
            receive = resolve;
            postMessage({ type: 'source', index, at, count, buffer: scratch }, [scratch.buffer]);
          });
          guard();
        } else if (t.pcm) scratch.set(t.pcm.subarray(at, at + count));
        else t.read(scratch, at, count);
        if (h.write(scratch.subarray(0, count), { at: at * 2 }) !== 2 * count)
          throw Error('Short source write');
        if (at && at % (64 * scratch.length) === 0) {
          await wait(0);
          guard();
        }
      }
      h.flush();
      delete t.pcm;
      t.read = (dst, at, count) => {
        const r = performance.now();
        if (h.read(dst.subarray(0, count), { at: at * 2 }) !== count * 2)
          throw Error('Short source read');
        phases.read += performance.now() - r;
        phases.reads++;
      };
    }
    guard();
    const file = await dir.getFileHandle('mix.wav', { create: true });
    sink = await file.createWritable();
    await sink.write(header(total));
    const encoded = new DataView(new ArrayBuffer(size * 2));
    let written = 0,
      index = 0,
      updated = -Infinity;
    const start = performance.now();
    phases.stage = start - begun;
    // Identical PCM16 packing and disk writes for both paths.
    async function consume(block) {
      guard();
      const t = performance.now();
      for (let i = 0; i < block.length; i++) {
        const v = block[i];
        if (!Number.isFinite(v)) throw Error('Invalid audio');
        encoded.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(v * 32768))), true);
      }
      phases.encode += performance.now() - t;
      if (job.failAt === index) throw Error('Injected write failure');
      if (delay) {
        postMessage({ type: 'waiting', index: index + 1 });
        await wait(delay);
        guard();
      }
      const w = performance.now();
      await sink.write(new Uint8Array(encoded.buffer, 0, block.length * 2));
      phases.write += performance.now() - w;
      phases.writes++;
      written += block.length;
      index++;
      guard();
      if (performance.now() - updated > 80 || written === total) {
        postMessage({ type: 'progress', written, index, total });
        updated = performance.now();
      }
    }
    if (baseline) {
      const audio = engine.full(tracks, total);
      for (let i = 0; i < total; i += size) await consume(audio.subarray(i, i + size));
    } else {
      for (const block of engine.blocks(tracks, total, size)) await consume(block);
    }
    guard();
    if (written !== total) throw Error('Incomplete render');
    const closing = performance.now();
    await sink.close();
    phases.close = performance.now() - closing;
    sink = null;
    guard();
    const ms = performance.now() - start;
    for (const [i, h] of handles.entries()) {
      h.close();
      await dir.removeEntry('lane' + i);
    }
    handles = [];
    const result = await file.getFile();
    if (result.size !== 44 + total * 2) throw Error('Incomplete WAV');
    guard();
    phases.cleanup = performance.now() - start - ms;
    phases.mixAndOther = ms - phases.read - phases.encode - phases.write - phases.close;
    postMessage({ type: 'done', file: result, name, ms, phases, frames: total });
    complete = true;
  } finally {
    for (const h of handles)
      try {
        h.close();
      } catch {}
    if (sink)
      try {
        await sink.abort();
      } catch {}
    if (!complete) await root.removeEntry(name, { recursive: true });
  }
}
onmessage = ({ data }) => {
  if (data.cancel) {
    cancel = true;
    receive?.();

    return;
  }

  if (data.slab) {
    receive?.(data.slab);
    receive = null;
    return;
  }
  if (started) return;
  started = true;
  run(data).catch((e) =>
    postMessage({ type: e.name === 'AbortError' ? 'cancelled' : 'failed', message: e.message }),
  );
};
