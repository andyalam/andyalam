// Portfolio prototype. Mono PCM16 with synchronous range reads.
// Each yielded view expires on the next iteration. Async consumers must await their sink before advancing.
function makeRenderer(sumTracks, clipGain) {
  function* blocks(tracks, total, size) {
    if (!Number.isSafeInteger(total) || total < 0) throw RangeError('Invalid duration');
    for (const t of tracks) {
      if (t.pan || t.side || t.clips.some((c) => c.sideTake)) throw Error('Requires a mono timeline');
      if (!Number.isSafeInteger(t.offset) || t.offset < 0) throw RangeError('Invalid offset');
      for (const c of t.clips) {
        if (
          !Number.isSafeInteger(c.start) ||
          !Number.isSafeInteger(c.end) ||
          c.start < 0 ||
          c.end < c.start
        )
          throw RangeError('Invalid clip');
        if (c.take != null && (!(c.take instanceof Int16Array) || c.end > c.take.length))
          throw RangeError('Incomplete punch-in');
      }
    }
    if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('Invalid block size');
    const input = new Int16Array(size),
      output = new Float32Array(size);
    const solo = tracks.some((t) => t.solo);
    const lanes = tracks
      .filter((t) => !t.muted && (!solo || t.solo))
      .map((track) => ({ track, index: 0, position: track.offset }));
    for (let base = 0; base < total; base += size) {
      const stop = Math.min(total, base + size);
      output.fill(0);
      for (const lane of lanes) {
        const { track } = lane,
          scale = track.volume / (100 * 32768);
        while (lane.position < stop && lane.index < track.clips.length) {
          const clip = track.clips[lane.index],
            end = lane.position + clip.end - clip.start;
          const dst = Math.max(base, lane.position),
            start = clip.start + dst - lane.position;
          const count = Math.min(end, stop) - dst;
          if (count > 0) {
            if (clip.take) input.set(clip.take.subarray(start, start + count));
            else track.read(input, start, count);
            const fixed = !clip.fadeIn && !clip.fadeOut && !clip.curve;
            for (let j = 0; j < count; j++) {
              const gain = fixed ? 1 : clipGain(clip, start + j);
              output[dst - base + j] += input[j] * scale * gain;
            }
          }
          if (end > stop) break;
          lane.position = end;
          lane.index++;
        }
      }
      yield output.subarray(0, stop - base);
    }
  }
  function stream(tracks, total, size, emit) {
    let base = 0;
    for (const block of blocks(tracks, total, size)) {
      const result = emit(block, base);
      if (result?.then) throw Error('Use blocks() for an async sink');
      base += block.length;
    }
  }
  function fixture(voice, n, total, seconds = 15, mode = 'both') {
    const step = seconds * 44100;
    return Array.from({ length: n }, (_, i) => {
      const clips = [];
      for (let start = 0; start < total; start += step) {
        const end = Math.min(total, start + step);
        const fade = mode === 'both' || mode === 'fades' ? 220 : 0;
        clips.push({
          start,
          end,
          fadeIn: fade,
          fadeOut: fade,
          curve:
            i === 0 && (mode === 'both' || mode === 'curve')
              ? [
                  { frame: start, gain: 100 },
                  { frame: Math.floor((start + end) / 2), gain: 35 },
                  { frame: end, gain: 100 },
                ]
              : undefined,
        });
      }
      return {
        offset: 0,
        volume: 80 / n,
        clips,
        read(dst, start, count) {
          let at = (start + i * 17333) % voice.length;
          for (let j = 0; j < count;) {
            const len = Math.min(count - j, voice.length - at);
            dst.set(voice.subarray(at, at + len), j);
            j += len;
            at = 0;
          }
        },
      };
    });
  }
  function full(tracks, total) {
    const out = new Float32Array(total);
    const lanes = tracks.map((t) => {
      const pcm = new Int16Array(Math.max(...t.clips.map((c) => c.end), 0));
      t.read(pcm, 0, pcm.length);
      return { ...t, pcm };
    });
    sumTracks(out, lanes);
    return out;
  }
  function verify(tracks, total, size) {
    const ref = full(tracks, total);
    let seen = 0;
    stream(tracks, total, size, (out, base) => {
      if (base !== seen) throw Error('Gap in output');
      for (let j = 0; j < out.length; j++) {
        if (!Number.isFinite(out[j]) || !Object.is(out[j], ref[base + j]))
          throw Error('Mismatch at ' + (base + j));
      }
      seen += out.length;
    });
    if (seen !== total) throw Error('Incomplete output');
    return seen;
  }
  function compare(voice, n, total, size, rounds = 5, mode = 'both') {
    const tracks = fixture(voice, n, total, 15, mode);
    const verified = verify(tracks, total, size);
    const runs = [[], []];
    for (let i = 0; i < rounds; i++)
      for (const k of i % 2 ? [1, 0] : [0, 1]) {
        let last;
        const t = performance.now();
        if (k)
          stream(tracks, total, size, (block) => {
            last = block[block.length - 1];
          });
        else last = full(tracks, total)[total - 1];
        const ms = performance.now() - t;
        if (!Number.isFinite(last)) throw Error('Invalid tail');
        runs[k].push(+ms.toFixed(2));
      }
    return {
      n,
      total,
      size,
      verified,
      mode,
      runs,
      median: runs.map((row) => [...row].sort((a, b) => a - b)[Math.floor(rounds / 2)]),
    };
  }
  return { blocks, stream, fixture, full, verify, compare };
}
if (typeof module !== 'undefined') module.exports = makeRenderer;
