(() => {
  const el = (id) => document.getElementById(id);
  const write = (id, value) => {
    el(id).textContent = value;
  };
  const bars = [...document.querySelectorAll('.meter progress')];
  const samples = [
    20, 21, 20, 40, 60, 44, 29, 76, 83, 67, 63, 58, 63, 75, 69, 79, 79, 87, 79, 61, 51, 41, 32, 29, 34,
    26, 20, 20, 21, 21, 20, 20, 20, 21, 20, 20, 21, 20, 21, 21, 20, 21, 20, 20, 20, 21, 20, 20, 21, 20,
    21, 20, 20, 21, 20, 20, 20, 20, 20, 20, 41, 65, 57, 70, 61, 69, 63, 37, 49, 36, 46, 40, 37, 22, 21,
    24, 78, 75, 53, 21, 45, 33, 84, 98, 80, 64, 57, 49, 37, 29, 25, 20, 30, 23, 20, 21,
  ].map((h) => {
    const bar = document.createElement('i');
    bar.style.height = h + '%';
    el('signal').append(bar);
    return bar;
  });
  // A simulated clock separates captured samples from completed transactions.
  let timer,
    start,
    elapsed = 0,
    saved = 0,
    recoverable = false;
  function meters() {
    [elapsed, saved].forEach((time, i) => {
      bars[i].value = time;
      bars[i].nextElementSibling.textContent = time.toFixed(2) + ' s';
    });
    samples.forEach((bar, i) => {
      const t = (10 * (i + 1)) / samples.length;
      bar.className = t <= saved ? 'saved' : t <= elapsed ? 'pending' : '';
    });
  }
  function stop(state, note) {
    clearInterval(timer);
    timer = null;
    recoverable = saved > 0 && (state === 'Tab closed' || state === 'Storage full');
    write('recStatus', state);
    write('recNote', note);
    el('record').disabled = false;
    el('crash').disabled = el('quota').disabled = true;
    write('record', state === 'Ready' ? 'Record' : 'Record again');
    meters();
  }
  function tick() {
    const t = (performance.now() - start) / 1000;
    elapsed = Math.min(10, t);
    saved = Math.max(0, Math.min(10, Math.floor(t - 0.25)));
    meters();
    if (saved === 10) stop('Complete', 'All 10 packets committed. The WAV contains 480,000 frames.');
  }
  function begin() {
    start = performance.now();
    el('record').disabled = true;
    el('crash').disabled = el('quota').disabled = false;
    write('recStatus', 'Recording');
    write(
      'recNote',
      'Amber samples are in flight. Green samples have committed and can survive a crash.',
    );
    tick();
    timer = setInterval(tick, 50);
  }
  function interrupt(crash) {
    tick();
    if (!timer) return;
    const lost = (elapsed - saved).toFixed(2);
    stop(
      crash ? 'Tab closed' : 'Storage full',
      lost +
        ' s never committed. ' +
        (saved
          ? 'Rebuild ' + saved + ' s from ' + (saved * 48000).toLocaleString('en-US') + ' saved frames.'
          : 'No complete packet was saved.'),
    );
    if (saved) write('record', crash ? 'Reopen tab' : 'Recover audio');
  }
  el('crash').onclick = () => interrupt(true);
  el('quota').onclick = () => interrupt(false);

  el('record').onclick = () => {
    if (recoverable) {
      elapsed = saved;
      stop(
        'Recovered',
        saved +
          ' s recovered. The WAV header describes ' +
          (saved * 96000).toLocaleString('en-US') +
          ' bytes of audio. Unsaved samples are gone.',
      );
    } else begin();
  };
  el('clearRec').onclick = () => {
    saved = elapsed = 0;
    stop('Ready', 'Ten seconds of simulated audio. No microphone needed.');
  };
  el('clearRec').click();

  let shared, version, base, latest, syncPhase, events;
  function describe(next, message) {
    syncPhase = next;
    const finished = syncPhase === 'finished';
    const conflict = syncPhase === 'conflict';
    write('localRev', syncPhase === 'copy' ? 'Copy · v1' : 'Draft · v' + base);
    write('remoteRev', 'Project · v' + version);
    write('transfer', conflict ? '≠' : syncPhase === 'lost' ? '×' : finished ? '✓' : '→');
    write('history', events.join(' → '));
    write('syncNote', message);
    write(
      'save',
      conflict
        ? shared
          ? 'Export & reopen'
          : 'Keep both'
        : syncPhase === 'lost'
          ? 'Retry A'
          : 'Save A',
    );
    el('save').disabled = finished || syncPhase === 'copy';
    el('drop').disabled = syncPhase !== 'ready';
    el('race').disabled = !['ready', 'lost'].includes(syncPhase) || latest === 'B';
  }
  function reset() {
    shared = el('syncMode').selectedIndex === 1;
    base = version = 7;
    latest = null;
    events = ['v7'];
    describe(
      'ready',
      shared
        ? 'Both editors start at v7. Shared projects check the base revision on every update.'
        : 'Two devices start at v7. Drop the reply to leave operation A pending.',
    );
  }
  function submit(loseReply) {
    if (syncPhase === 'conflict') {
      if (shared) {
        base = version;
        describe(
          'finished',
          'Simulated export and reopen. The mix is preserved as audio. The server project remains unchanged.',
        );
      } else
        describe(
          'copy',
          'The local edit becomes a separate project. The remote version downloads as a second recording.',
        );
    } else if (!shared && latest === 'A') {
      base = version;
      describe(
        'finished',
        'A is still the latest operation. The server returns its existing revision without a duplicate write.',
      );
    } else if (base !== version) {
      describe(
        'conflict',
        'HTTP 409. ' +
          (shared
            ? 'The revision changed. Export the local mix before reopening.'
            : 'B is now the latest operation. The stale revision cannot overwrite it. Keep both to preserve the edits separately.'),
      );
    } else {
      latest = 'A';
      events.push('A · v' + ++version);
      if (loseReply)
        describe(
          'lost',
          'A committed, but the response was lost. Retry now, or let B load the latest revision and save first.',
        );
      else {
        base = version;
        describe('finished', 'A saved successfully. The client received the new revision.');
      }
    }
  }
  el('syncMode').onchange = el('resetSync').onclick = reset;
  el('save').onclick = () => submit(false);
  el('drop').onclick = () => submit(true);
  el('race').onclick = () => {
    latest = 'B';
    events.push('B · v' + ++version);
    describe(
      syncPhase === 'lost' ? 'lost' : 'remote',
      'B fetched the latest revision and saved. A still has v7. Submit A to test the revision guard.',
    );
  };
  reset();

  const drills = [
    [
      [
        'Healthy',
        'WAV writes · on',
        'Files · intact',
        'A recording upload needs free space on the host volume.',
        'Fill disk',
      ],
      [
        'Critical',
        'New upload · failed',
        'Local draft · intact',
        'The write cannot finish. Keep the browser copy and check mounts, quotas and the storage alert.',
        'Expand volume',
      ],
      [
        'Verifying',
        'Capacity · restored',
        'Upload · pending',
        'Check free space and a storage round trip before retrying from the local draft.',
        'Retry upload',
      ],
      [
        'Recovered',
        'Upload · saved',
        'Playback · verified',
        'The retry completed. Existing recordings were preserved.',
      ],
    ],
    [
      [
        'Healthy',
        'Host · online',
        'Snapshot · 6 h old',
        'This scenario assumes the last usable snapshot is six hours old.',
        'Stop host',
      ],
      [
        'Offline',
        'API + web · down',
        'Database · down',
        'The host is unavailable. Check the uptime alarm, host status and budget action. A container rollback cannot repair this failure.',
        'Restore snapshot',
      ],
      [
        'Isolated',
        'Replacement · up',
        'Traffic · blocked',
        'Restore the database and audio together. Invalidate old sessions. Check counts, project revisions and playback.',
        'Verify and switch',
      ],
      [
        'Recovered',
        'Traffic · on',
        '6 h at risk',
        'The replacement passes checks. Writes since the snapshot may be missing. Device-only drafts remain on their devices.',
      ],
    ],
    [
      [
        'Active',
        'Access · paid',
        'Preview · public',
        'A listener has access through the paid-through date. Cancellation alone does not end that period early.',
        'Expire access',
      ],
      [
        'Expired',
        'Full file · denied',
        'Preview · public',
        'The next protected request fails its access check. A previously downloaded copy cannot be revoked.',
        'Confirm renewal',
      ],
      [
        'Active',
        'Full file · allowed',
        'Preview · public',
        'The simulated server confirms a new paid period before allowing full playback.',
      ],
    ],
    [
      [
        'Processed',
        'Event A · stored',
        'Effects · 1',
        'One verified test event has been recorded for this connected account.',
        'Replay event A',
      ],
      [
        'Duplicate',
        'Deliveries · 2',
        'Effects · 1',
        'The account and event ID already exist. The unique key prevents processing the same delivery twice.',
        'Check access',
      ],
      [
        'Reconciled',
        'Event rows · 1',
        'Effects · 1',
        'The sandbox keeps one event record. The replay grants no extra subscription time.',
      ],
    ],
  ];
  let phase = 0;
  function incident(i) {
    phase = i;
    const [status, a, b, note, next] = drills[el('incident').selectedIndex][phase];
    write('health', status);
    write('opsNote', note);
    write('inject', next || 'Run again');
    el('services').replaceChildren(
      ...[a, b].map((t) => {
        const span = document.createElement('span');
        span.textContent = t;
        return span;
      }),
    );
    el('services').classList.toggle('incident', phase === 1);
  }
  el('incident').onchange = el('resetOps').onclick = () => incident(0);
  el('inject').onclick = () => incident((phase + 1) % drills[el('incident').selectedIndex].length);
  incident(0);

  function estimate() {
    const tracks = Number(el('tracks').value),
      mins = Number(el('minutes').value);
    const frames = tracks * mins * 60 * 48000;
    write('trackCount', tracks);
    write('length', mins);
    write('pcm', ((frames * 2) / 1048576).toFixed(1) + ' MiB');
    write('float', ((frames * 4) / 1048576).toFixed(1) + ' MiB');
  }
  el('tracks').oninput = el('minutes').oninput = estimate;
  estimate();
})();
