(() => {
  const data = [
    {
      n: 3,
      total: 13230000,
      size: 32768,
      verified: 13230000,
      mode: 'both',
      runs: [
        [202.5, 231.1, 212.8, 200.5, 204.4],
        [224.2, 212.4, 221.9, 213.7, 218.7],
      ],
      median: [204.4, 218.7],
    },
    {
      n: 6,
      total: 26460000,
      size: 32768,
      verified: 26460000,
      mode: 'both',
      runs: [
        [806, 716.5, 643.2, 671.7, 663.9],
        [1463, 811.2, 809.6, 815.1, 846.6],
      ],
      median: [671.7, 815.1],
    },
    {
      n: 2,
      total: 79380000,
      size: 32768,
      verified: 79380000,
      mode: 'both',
      runs: [
        [964.8, 992.7, 979.3, 932.6, 942.8],
        [1096.5, 1093.5, 1100.8, 1106, 1100.6],
      ],
      median: [964.8, 1100.6],
    },
    {
      n: 3,
      total: 13230000,
      size: 32768,
      verified: 13230000,
      mode: 'fixed',
      runs: [
        [96, 60, 59.2, 67.4, 67.1],
        [101.3, 99, 98.2, 118.7, 118.5],
      ],
      median: [67.1, 101.3],
    },
    {
      n: 3,
      total: 13230000,
      size: 32768,
      verified: 13230000,
      mode: 'fades',
      runs: [
        [152.5, 168.1, 179.5, 149.7, 155.5],
        [178.5, 178.7, 193.6, 185, 182.6],
      ],
      median: [155.5, 182.6],
    },
    {
      n: 3,
      total: 13230000,
      size: 32768,
      verified: 13230000,
      mode: 'curve',
      runs: [
        [164.9, 157.3, 161.2, 158.5, 159.2],
        [202.1, 199.7, 201.9, 198.9, 199.2],
      ],
      median: [159.2, 199.7],
    },
  ];
  const $ = (id) => document.getElementById(id),
    write = (id, v) => ($(id).textContent = v);
  const fmt = (v) => v.toLocaleString('en-US'),
    sample = $('block14'),
    scope = $('scope14'),
    pen = scope.getContext('2d');
  let voice;
  function draw() {
    const entry = data[$('size14').selectedIndex],
      a = (+sample.value - 1) * entry.size,
      b = Math.min(a + entry.size, entry.total),
      clip = 15 * 44100;
    write('index14', fmt(+sample.value) + ' / ' + fmt(+sample.max));

    const at = (frame) =>
      Math.floor(frame / 44100 / 60) + ':' + ((frame / 44100) % 60).toFixed(2).padStart(5, '0');
    scope.setAttribute(
      'aria-label',
      'Block from ' + at(a) + ' to ' + at(b) + ' · ' + fmt(b - a) + ' frames',
    );
    sample.setAttribute('aria-valuetext', scope.getAttribute('aria-label'));
    pen.clearRect(0, 0, 880, 124);
    const left = a - 4 * entry.size;
    for (let x = 0; x < 880; x += 6) {
      const f = Math.floor(left + (x * entry.size) / 100);
      if (f < 0 || f >= entry.total) continue;
      let peak = 0;
      if (voice)
        for (let k = 0; k < 800; k += 8)
          peak = Math.max(peak, Math.abs(voice[(f + k) % voice.length]) / 32768);
      const h = 4 + 74 * Math.sqrt(peak);
      pen.fillStyle = x >= 400 && x < 500 ? '#ffcd85' : '#9ad9b1';
      pen.fillRect(x, 45 - h / 2, 4, h);
    }
    pen.fillStyle = '#ffcd852b';
    pen.fillRect(400, 1, 100, 88);
    pen.strokeStyle = '#ffcd85';
    pen.strokeRect(400, 1, 100, 88);
    pen.fillStyle = '#fffbea';
    pen.font = scope.clientWidth < 400 ? '27px monospace' : '23px monospace';
    pen.fillText(at(a) + ' – ' + at(b), 0, 119);
    const edge = Math.ceil(Math.max(1, left) / clip) * clip;
    if (edge < b && edge > a && edge < entry.total) {
      const x = ((edge - left) * 100) / entry.size;
      pen.fillRect(x, 1, 2, 88);
    }
    pen.textAlign = 'right';
    pen.fillText(
      edge > a && edge < b && edge < entry.total ? 'Crosses a clip join' : fmt(b - a) + ' frames',
      880,
      119,
    );
    pen.textAlign = 'left';
  }
  const memory = [
    [325.1, 608],
    [203.0, 813],
    [833.5, 1837],
    [433.8, 2583],
    [1040.0, 2968],
    [438.1, 3718],
  ];
  // Matched full-buffer control with whole-track copies from clone.jsonl.
  const cloneFull = [
    [468.4, 820],
    [1277.7, 2302],
    [1143.4, 4435],
  ];
  function compare() {
    const i = $('size14').selectedIndex,
      r = data[i];
    const [full, t1] = memory[i * 2],
      [chunk, t2] = memory[i * 2 + 1];
    write(
      'runInfo',
      i === 1 ? 'Median · 3 exports per path · 32,768 frames' : 'One export per path · 32,768 frames',
    );
    const [peak, time] = cloneFull[i];
    write('copyPeak', fmt(peak) + ' MiB');
    write('copyTime', fmt(time) + ' ms');
    document.querySelector('.middle17 i').style.width = (100 * full) / peak + '%';
    write('fast14', fmt(t1) + ' ms');
    write('slow14', fmt(t2) + ' ms');
    write('mem14', full.toFixed(1) + ' MiB');
    write('mem15', chunk.toFixed(1) + ' MiB');
    document.querySelector('.tiny14 i').style.width = (100 * chunk) / peak + '%';
    write(
      'trade14',
      Math.round((1 - chunk / peak) * 100) +
        '% lower peak RSS from first to last. ' +
        (i === 1
          ? 'Block mixing alone saved 48% but added 746 ms.'
          : 'All three paths produced the same WAV.'),
    );
    sample.max = Math.ceil(r.total / r.size);
    sample.value = 21;
    draw();
  }
  sample.oninput = draw;
  $('size14').onchange = compare;
  compare();
  const names = [
    '3 × 5 min',
    '6 × 10 min',
    '2 × 30 min',
    '3 × 5 · Fixed gain',
    '3 × 5 · Fades only',
    '3 × 5 · Curve only',
  ];
  $('table14').innerHTML =
    '<table><caption>Median and range in milliseconds · First three rows use fades and automation</caption><thead><tr><th>Mix</th><th>Full</th><th>Windowed</th></tr></thead><tbody>' +
    data
      .map(
        (d, i) =>
          '<tr><th>' +
          names[i] +
          '</th>' +
          d.runs
            .map(
              (row, k) =>
                '<td>' +
                d.median[k] +
                '<small>' +
                Math.min(...row) +
                '–' +
                Math.max(...row) +
                '</small></td>',
            )
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>';
  document.addEventListener('voice14', (e) => {
    voice = e.detail;
    draw();
    $('verify14').disabled = false;
  });
  $('verify14').onclick = () => {
    const button = $('verify14');
    button.disabled = true;
    write('result14', 'Checking a three-track render in a worker…');
    let worker;
    function done(msg) {
      worker?.terminate();
      button.disabled = false;
      write('result14', msg);
    }
    try {
      const code =
        [interpolated, clipGain, sumTracks, makeRenderer].map(String).join('\n') +
        '\nonmessage=({data})=>postMessage(makeRenderer(sumTracks,clipGain).compare(data,3,1323000,32768,3));';
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = ({ data: r }) =>
        done(
          fmt(r.verified) +
            ' samples matched · Full ' +
            r.median[0] +
            ' ms · Windowed ' +
            r.median[1] +
            ' ms · Median of three',
        );
      worker.onerror = () => done('Comparison failed. No match verified.');
      worker.postMessage(voice);
    } catch {
      done('Worker unavailable. Run the downloadable comparison instead.');
    }
  };
  let stage, draft, remote, sent;
  function paint(next, arrow, note) {
    write(
      'draft14',
      draft
        ? draft.edit + ' · base ' + draft.base + (draft.writer === 2 ? ' · tab 2' : '')
        : 'No pending edits',
    );
    write('remote14', remote);
    write('arrow14', arrow);
    write('raceNote', note);
    write('step14', next);
  }
  function reset() {
    stage = 0;
    draft = { base: 7, writer: 1, edit: 'A' };
    remote = 'Revision 7';
    paint(
      'Send edit A',
      '→',
      'Edit A is stored locally. Start a save to capture its revision and writer.',
    );
  }
  $('reset14').onclick = reset;
  $('writer14').onchange = reset;
  $('step14').onclick = () => {
    const mode = $('writer14').value;
    if (stage === 0) {
      sent = { ...draft };
      remote = 'A · rev 8';
      stage = 1;
      paint(
        { same: 'Make edit B', other: 'Edit in tab 2', none: 'Deliver reply', new: 'Receive rev 9' }[
          mode
        ],
        '…',
        'The server saved A as revision 8. Its reply is still in flight.',
      );
      return;
    }
    if (stage === 1 && mode !== 'none') {
      draft = { edit: 'B', writer: mode === 'other' ? 2 : 1, base: mode === 'new' ? 9 : 7 };
      if (mode === 'new') remote = 'Revision 9';
      stage = 2;
      paint(
        'Deliver reply',
        '…',
        mode === 'new'
          ? 'A newer update arrived first. The draft now builds on revision 9.'
          : 'Edit B reached local storage while the reply for A was delayed.',
      );
      return;
    }
    if (stage === 3) {
      reset();
      return;
    }
    stage = 3;
    let note;
    if (draft.base !== sent.base)
      note = 'The base changed. Ignore the old reply and keep the newer revision.';
    else if (draft.writer === sent.writer && draft.edit === sent.edit) {
      draft = null;
      note = 'The saved snapshot still matches. Clear the local draft.';
    } else if (draft.writer === 1) {
      draft.base = 8;
      note = 'Keep B unsaved and advance its base to 8. The reply only confirms A.';
    } else note = 'Tab 2 owns this draft. Leave its base and unsaved edit alone.';
    paint('Replay', '←', note);
  };
  reset();
})();
