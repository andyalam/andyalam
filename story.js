// The control surface is local to this page. mixer.js is transpiled Studio code.
(() => {
  const $ = (id) => document.getElementById(id);
  const play = $('playMix'),
    rate = 44100,
    length = Math.round(5.09 * rate);
  const decoded = {},
    decoder = new OfflineAudioContext(1, length, rate);
  let ctx,
    source,
    startTime,
    offset = 0,
    buffer,
    animation,
    worker;
  let clean = false,
    revision = 0,
    playing = false;
  const inspect = $('scopeMix'),
    pen = inspect.getContext('2d');
  inspect.width = 1000;
  inspect.height = 140;
  let display;
  function paint(t) {
    if (!display || $('audioLayer').hidden) return;
    pen.clearRect(0, 0, 1000, 140);
    pen.drawImage(display, 0, 0);
    const x = (1000 * t) / 5.09;
    pen.fillStyle = '#ffcf8733';
    pen.fillRect(0, 0, x, 140);
    pen.fillStyle = '#ffcf87';
    pen.fillRect(x, 0, 3, 140);
    $('frameOut').textContent = 'Frame ' + Math.round(t * rate).toLocaleString('en-US');
  }
  $('toRecovery').onclick = () => {
    const btn = document.querySelector('[aria-controls="storage"]');
    btn.click();
    btn.focus();
  };
  const tracks = ['narrator', 'nature'];
  const scaled = (v) => Math.min(32767, Math.max(-32768, Math.round(v * 32768)));
  function renderWorker() {
    let samples;
    self.onmessage = ({ data }) => {
      if (data.samples) {
        samples = data.samples;
        return;
      }
      const { id, keys, levels, size } = data;
      const out = new Float32Array(size);
      const lanes = keys.map((key, i) => ({
        pcm: samples[key],
        volume: levels[i],
        muted: !levels[i],
        offset: 0,
        clips: [{ start: 0, end: Math.min(samples[key].length, size) }],
      }));
      lanes[0].clips = data.clips;
      sumTracks(out, lanes);
      self.postMessage({ id, out, label: data.label }, [out.buffer]);
    };
  }
  function waveform(id, data, max, color) {
    const canvas = $(id);
    canvas.width = 780;
    canvas.height = 100;
    const pen = canvas.getContext('2d');
    pen.fillStyle = color;
    for (let i = 0; i < 130; i++) {
      let peak = 0;
      for (
        let j = Math.floor((i * length) / 130);
        j < Math.min(data.length, ((i + 1) * length) / 130);
        j++
      )
        peak = Math.max(peak, Math.abs(data[j]) / max);
      const height = 2 + 94 * Math.min(1, peak) ** 0.65;
      pen.fillRect(i * 6, 50 - height / 2, 4, height);
    }
  }
  function time() {
    return playing ? Math.min(5.09, Math.max(0, ctx.currentTime - startTime)) : offset;
  }
  function draw() {
    const t = time();
    $('clock').textContent = t.toFixed(2) + ' / 5.09 s';
    document.querySelector('.stems').style.setProperty('--at', (100 * t) / 5.09 + '%');
    $('seek').value = t;
    paint(t);
    if (playing) animation = requestAnimationFrame(draw);
  }
  function pause(end = false) {
    offset = end ? 0 : time();
    playing = false;
    document.querySelector('.signalboard').classList.remove('running');
    if (source) {
      source.onended = null;
      source.stop();
      source = null;
    }
    cancelAnimationFrame(animation);
    play.textContent = 'Play mix';
    $('playHere').textContent = 'Play signal';
    draw();
  }
  function schedule() {
    const next = ctx.createBufferSource();
    next.buffer = buffer;
    next.connect(ctx.destination);
    const when = ctx.currentTime + 0.012;
    const pos = playing ? Math.max(0, when - startTime) : offset;
    if (pos >= 5.09) {
      pause(true);
      return;
    }
    if (source) {
      source.onended = null;
      source.stop(when);
    }
    next.start(when, pos);
    next.onended = () => pause(true);
    if (!playing) startTime = when - pos;
    source = next;
    playing = true;
    document.querySelector('.signalboard').classList.add('running');
    play.textContent = 'Pause';
    $('playHere').textContent = 'Pause';
    cancelAnimationFrame(animation);
    draw();
  }
  // Keep one render running and replace the queued request when the slider moves.
  let busy = false,
    queued = null,
    lastSpeech;
  let sent;
  function dispatch(job) {
    sent = job;
    busy = true;
    worker.postMessage(job);
  }
  let cut = false;
  const defaults = [66150, 132300, 100, false];
  const perTake = new Map();
  function restoreEdit([a, b, g, removed]) {
    $('outFrame').min = 500;
    $('outFrame').max = length;
    $('inFrame').max = b - 500;
    $('outFrame').value = b;
    $('inFrame').value = a;
    $('dip').value = g;
    cut = removed;
  }
  let lastRender, reviewUrl;
  function reviewMix() {
    if (!lastRender || busy) {
      $('reviewState').textContent = 'Original narration · Mix still loading';
      return;
    }
    const bytes = new ArrayBuffer(44 + lastRender.length * 2);
    const view = new DataView(bytes);
    const tag = (offset, text) =>
      [...text].forEach((letter, i) => view.setUint8(offset + i, letter.charCodeAt(0)));
    tag(0, 'RIFF');
    tag(8, 'WAVEfmt ');
    tag(36, 'data');
    for (const [at, n] of [
      [4, bytes.byteLength - 8],
      [16, 16],
      [24, rate],
      [28, rate * 2],
      [40, bytes.byteLength - 44],
    ])
      view.setUint32(at, n, true);
    for (const [at, n] of [
      [20, 1],
      [22, 1],
      [32, 2],
      [34, 16],
    ])
      view.setUint16(at, n, true);
    lastRender.forEach((v, i) => view.setInt16(44 + i * 2, scaled(v), true));
    if (reviewUrl) URL.revokeObjectURL(reviewUrl);
    reviewUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    $('reviewClip').src = reviewUrl;
    $('reviewState').textContent = $('mixState').textContent;
  }
  $('gallery').addEventListener('tourchange', (event) => {
    if (event.detail === 'review') reviewMix();
  });
  $('gallery').addEventListener('close', () => {
    if (reviewUrl) {
      $('reviewClip').src = 'original.wav';
      URL.revokeObjectURL(reviewUrl);
      reviewUrl = null;
    }
  });
  $('reviewMix').onclick = () => document.querySelector('[data-tour="review"]').click();
  const selection = () => [+$('inFrame').value, +$('outFrame').value, +$('dip').value];
  function overlay() {
    const [a, b, g] = selection(),
      c = $('speech'),
      p = c.getContext('2d'),
      x = (a * c.width) / length,
      y = (b * c.width) / length;
    p.fillStyle = cut ? '#c84a3544' : '#e6a63244';
    p.fillRect(x, 0, y - x, c.height);
    p.strokeStyle = cut ? '#af3222' : '#a85b12';
    p.lineWidth = 5;
    p.beginPath();
    p.moveTo(x, 100);
    p.lineTo(x, 4);
    p.lineTo((x + y) / 2, cut ? 96 : 96 - 0.92 * g);
    p.lineTo(y, 4);
    p.lineTo(y, 100);
    p.stroke();
  }
  const editor = document.querySelector('.splice');
  editor.ontoggle = () => {
    lastSpeech = null;
    mix();
  };
  for (const id of ['inFrame', 'outFrame', 'dip']) $(id).oninput = mix;
  $('splice').onclick = () => {
    cut = !cut;
    mix();
  };
  $('undoEdit').onclick = () => {
    restoreEdit(defaults);
    mix();
  };
  $('audition').onclick = () => {
    pause(true);
    offset = Math.max(0, +$('inFrame').value / rate - 0.35);
    draw();
    play.click();
  };
  function mix() {
    if (!worker) return;
    const keys = [clean ? 'clear' : 'original', 'night'];
    const levels = tracks.map((t, i) =>
      $(t).getAttribute('aria-pressed') === 'true' ? (i ? Number($('gain').value) : 85) : 0,
    );
    $('volume').textContent = $('gain').value + '%';
    const muted = !levels[0];
    $('muteHere').textContent = muted ? 'Restore voice' : 'Mute voice';
    $('muteHere').setAttribute('aria-pressed', String(muted));
    document.querySelector('.routesound').classList.toggle('silent', muted);
    if (!lastSpeech) waveform('bed', decoded.night, 32768, '#a45122');
    if (editor.open || lastSpeech !== keys[0]) waveform('speech', decoded[keys[0]], 32768, '#1c7055');
    lastSpeech = keys[0];
    const end = Math.min(length, decoded[keys[0]].length);
    $('outFrame').min = 500;
    $('outFrame').max = end - 300;
    $('inFrame').max = +$('outFrame').value - 500;
    $('outFrame').min = +$('inFrame').value + 500;
    const [a, b, g] = selection();
    $('startNum').textContent = a;
    $('endNum').textContent = b;
    $('dipNum').textContent = g + '%';
    $('dip').disabled = cut;
    $('splice').textContent = cut ? 'Restore' : 'Cut range';
    $('splice').setAttribute('aria-pressed', cut);
    $('editInfo').textContent =
      ((b - a) / rate).toFixed(2) +
      ' s ' +
      (cut
        ? 'removed. Later speech shifts left. Ambience stays in place.'
        : 'selected. Lower the midpoint gain or cut the range.');
    const status = cut ? ((b - a) / rate).toFixed(2) + ' s cut' : g === 100 ? '' : 'Midpoint ' + g + '%';
    $('activeEdit').textContent = status ? ' · ' + status : '';
    $('reviewMix').disabled = true;
    document.dispatchEvent(new CustomEvent('liveSnapshot', { detail: null }));
    if (editor.open || status) overlay();
    const curve =
      g === 100
        ? undefined
        : [
            { frame: a, gain: 100 },
            { frame: Math.floor((a + b) / 2), gain: g },
            { frame: b, gain: 100 },
          ];
    const clips = cut
      ? [
          { start: 0, end: a, fadeOut: Math.min(220, a) },
          { start: b, end, fadeIn: 220 },
        ]
      : [{ start: 0, end, curve }];
    const label = [
      clean ? 'Clear Voice' : 'Original',
      status,
      muted ? 'Voice muted' : '',
      levels[1] ? 'Ambience ' + levels[1] + '%' : 'Ambience muted',
    ]
      .filter(Boolean)
      .join(' · ');
    const job = { label, clips, keys, levels, size: length, id: ++revision };
    if (busy) queued = job;
    else dispatch(job);
  }
  function fail() {
    pause(true);
    play.disabled = true;
    play.textContent = 'Audio unavailable';
    $('playHere').textContent = 'Audio unavailable';
    $('meter').textContent = 'Open Studio to try the full editor.';
  }
  play.onclick = async () => {
    if (playing) {
      pause();
      return;
    }
    try {
      ctx ||= new AudioContext();
      await ctx.resume();
      document.querySelectorAll('audio').forEach((a) => a.pause());
      schedule();
    } catch {
      fail();
    }
  };
  document.querySelectorAll('audio').forEach(
    (a) =>
      (a.onplay = () => {
        if (playing) pause();
        document.querySelectorAll('audio').forEach((other) => {
          if (other !== a) other.pause();
        });
      }),
  );
  for (const key of ['raw', 'clean'])
    $(key).onclick = () => {
      perTake.set(clean, [...selection(), cut]);
      clean = key === 'clean';
      restoreEdit(perTake.get(clean) || defaults);
      $('clean').setAttribute('aria-pressed', clean);
      $('raw').setAttribute('aria-pressed', !clean);
      mix();
    };
  for (const key of tracks)
    $(key).onclick = () => {
      $(key).setAttribute('aria-pressed', $(key).getAttribute('aria-pressed') !== 'true');
      mix();
    };
  $('gain').oninput = mix;
  $('seek').oninput = () => {
    const resume = playing,
      target = Number($('seek').value);
    if (resume) pause();
    offset = target;
    draw();
    if (resume) schedule();
  };
  $('playHere').onclick = () => play.click();
  $('muteHere').onclick = () => $('narrator').click();
  document.addEventListener('layerchange', (e) => {
    if (e.detail === 'audioLayer') paint(time());
    if (!['audioLayer', 'cloud'].includes(e.detail) && playing) pause();
  });
  function benchmark({ data: { pcm, count } }) {
    const end = 5 * 44100,
      out = new Float32Array(end);
    const tracks = Array.from({ length: count }, () => ({
      pcm: pcm.slice(0, end),
      offset: 0,
      volume: 80 / count,
      clips: [{ start: 0, end }],
    }));
    const results = [[], []];
    for (let run = 0; run < 6; run++) {
      for (const mode of [0, 1]) {
        for (const track of tracks)
          track.clips[0].curve = mode
            ? [
                { frame: 0, gain: 100 },
                { frame: end / 2, gain: 25 },
                { frame: end, gain: 100 },
              ]
            : undefined;
        out.fill(0);
        const t = performance.now();
        sumTracks(out, tracks);
        const ms = performance.now() - t;
        if (!out.every(Number.isFinite) || !out.some((v) => v !== 0)) throw Error('Invalid signal');
        if (run) results[mode].push(ms);
      }
    }
    self.postMessage(results.map((row) => row.sort((a, b) => a - b)[2].toFixed(2)));
  }
  async function init() {
    for (const [key, wav] of Object.entries(takes)) {
      const bytes = Uint8Array.from(atob(wav), (c) => c.charCodeAt(0));
      const audio = await decoder.decodeAudioData(bytes.buffer);
      decoded[key] = Int16Array.from(audio.getChannelData(0), scaled);
    }
    const code =
      [interpolated, clipGain, sumTracks].map((fn) => fn.toString()).join('\n') +
      '\n(' +
      renderWorker.toString() +
      ')();';
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onerror = fail;
    worker.onmessage = ({ data: { id, out, label } }) => {
      busy = false;
      if (queued) {
        const job = queued;
        queued = null;
        dispatch(job);
        return;
      }
      if (id !== revision) return;
      lastRender = out;
      const lanes = sent.keys.map((key, i) => ({
        pcm: decoded[key],
        volume: sent.levels[i],
        muted: !sent.levels[i],
        offset: 0,
        clips: i === 0 ? sent.clips : [{ start: 0, end: Math.min(decoded[key].length, length) }],
      }));
      document.dispatchEvent(
        new CustomEvent('liveSnapshot', {
          detail: {
            lanes,
            total: length,
            label,
            key: JSON.stringify([sent.keys, sent.levels, sent.clips]),
          },
        }),
      );
      $('mixState').textContent = label;
      $('reviewMix').disabled = false;
      buffer = decoder.createBuffer(1, length, rate);
      buffer.copyToChannel(out, 0);
      waveform('sum', out, 1, '#334c90');
      display = document.createElement('canvas');
      display.width = 1000;
      display.height = 140;
      const g = display.getContext('2d');
      g.fillStyle = '#b8edc3';
      for (let i = 0; i < 250; i++) {
        let value = 0;
        for (let j = Math.floor((i * length) / 250); j < Math.floor(((i + 1) * length) / 250); j++)
          value = Math.max(value, Math.abs(out[j]));
        const h = 2 + 135 * Math.pow(value, 0.6);
        g.fillRect(i * 4, 70 - h / 2, 2.8, h);
      }
      paint(time());
      let peak = 0;
      for (const v of out) peak = Math.max(peak, Math.abs(v));
      $('meter').textContent =
        '44.1 kHz · ' +
        length.toLocaleString('en-US') +
        ' frames · ' +
        (peak ? (20 * Math.log10(peak)).toFixed(1) + ' dBFS peak' : 'Muted');
      if (playing) schedule();
      else play.textContent = 'Play mix';
      play.disabled = false;
      $('audition').disabled = false;
      $('playHere').disabled = false;
    };
    worker.postMessage({ samples: decoded });
    document.dispatchEvent(new CustomEvent('voice14', { detail: decoded.original }));
    $('render').disabled = false;
    $('render').onclick = () => {
      const count = +$('tracks').value;
      $('render').disabled = true;
      $('renderNote').textContent = 'Mixing five seconds of narration…';
      const src =
        [interpolated, clipGain, sumTracks].map(String).join('\n') +
        '\nonmessage=' +
        benchmark.toString();
      const address = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const bench = new Worker(address);
      URL.revokeObjectURL(address);
      function finish(msg) {
        bench.terminate();
        $('renderNote').textContent = msg;
        $('render').disabled = false;
      }
      bench.onerror = () => finish('Could not finish the mixer test.');
      bench.onmessage = ({ data }) =>
        finish(
          count +
            ' tracks · Fixed gain ' +
            data[0] +
            ' ms · Automated ' +
            data[1] +
            ' ms. Median of five runs each after one warm-up. Studio sumTracks only, excluding decoding, playback and effects.',
        );
      bench.postMessage({ pcm: decoded.original, count });
    };
    mix();
  }
  const load = () => {
    const script = document.createElement('script');
    script.onload = () => init().catch(fail);
    script.onerror = fail;
    script.src = './samples.js';
    document.head.append(script);
  };
  if ('IntersectionObserver' in window) {
    const nearby = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          nearby.disconnect();
          load();
        }
      },
      { rootMargin: '480px' },
    );
    nearby.observe(play);
    nearby.observe($('workloads'));
    nearby.observe($('render'));
    nearby.observe($('playHere'));
  } else load();
})();
(() => {
  const byId = (id) => document.getElementById(id);
  byId('captureLink').onclick = () => {
    document.querySelector('.milestones button').click();
    byId('pressure').open = true;
  };
  document.querySelector('[href="#maintenance"]').onclick = () => {
    byId('maintenance').open = true;
  };
  let pending = 0;
  byId('stall').onclick = () => {
    pending = (pending + 1) % 5;
    document.querySelector('.milestone .packets + strong').textContent =
      pending === 4 ? 'Capture stops' : pending ? 'Recording…' : 'Capture stops at four';
    document
      .querySelectorAll('.milestone .green .packets b')
      .forEach((b, i) => b.classList.toggle('waiting', i < pending));
    byId('stallState').textContent =
      pending === 4
        ? '4 pending · Capture stopped. Queued writes can drain.'
        : pending
          ? pending + ' pending · Still capturing'
          : 'Simulation · One packet per step';
    byId('stall').textContent = pending === 4 ? 'Reset' : pending ? 'Next packet' : 'Withhold replies';
  };
})();
