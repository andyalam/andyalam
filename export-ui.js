(() => {
  const $ = (id) => document.getElementById(id);
  const button = $('bounce'),
    link = $('wavLink'),
    speed = $('sinkDelay'),
    size = $('windowSize'),
    stop = $('cancelExport'),
    status = $('fileStatus'),
    meter = $('writeMeter');
  let snapshot,
    job,
    file,
    disposed = false,
    revision = 0,
    lastKey,
    ready = false;
  const supported =
    isSecureContext &&
    location.protocol !== 'file:' &&
    navigator.storage?.getDirectory &&
    navigator.locks &&
    window.Worker;
  // The versioned directory is a durable job marker. Its exclusive lock covers
  // creation, rendering and the lifetime of the downloadable file.
  const prefix = 'tg-export-v1-';
  const owned = /^tg-export-v1-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  async function remove(name) {
    if (!owned.test(name)) throw Error('Unrecognized export');
    const root = await navigator.storage.getDirectory();
    try {
      await root.removeEntry(name, { recursive: true });
    } catch (e) {
      if (e.name !== 'NotFoundError') throw e;
    }
  }
  async function recover() {
    const root = await navigator.storage.getDirectory();
    let count = 0;
    for await (const [name, entry] of root.entries()) {
      if (!owned.test(name) || entry.kind !== 'directory') continue;
      await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        await remove(name);
        count++;
      });
    }
    return count;
  }
  // Pause the inactivity deadline when the tab is hidden. A user-requested
  // cancellation has its own deadline and never waits for another message.
  const stallMs = 12000,
    cancelMs = 1500;
  function arm(current) {
    clearTimeout(current.timer);
    if (current !== job || current.ending || (!current.cancelled && document.hidden)) return;
    current.timer = setTimeout(
      () => {
        if (current !== job || current.ending) return;
        current.finish(
          current.cancelled
            ? 'Cancelled. The worker did not reply and was stopped.'
            : 'No progress for 12 seconds. Worker stopped. Try exporting again.',
        );
      },
      current.cancelled ? cancelMs : stallMs,
    );
  }
  document.addEventListener('visibilitychange', () => {
    if (job?.finish && !job.cancelled) arm(job);
  });
  function display() {
    button.disabled = !snapshot || !!job || !ready;
    stop.hidden = !job;
    speed.disabled = size.disabled = !!job;
    const frames = +size.value;
    $('poolLabel').textContent =
      (frames / 1024) * 2 +
      ' KiB read → ' +
      (frames / 1024) * 4 +
      ' KiB mix → ' +
      (frames / 1024) * 2 +
      ' KiB WAV';
    const stale = file && file.rev !== revision;
    button.textContent = stale ? 'Export latest' : 'Export WAV';
    link.hidden = !file;
    if (file) {
      link.textContent = (stale ? 'Earlier WAV' : 'Save WAV') + ' · r' + file.rev + ' ↓';
      link.download = 'before-sunrise-r' + file.rev + '.wav';
      if (!job && !file.notice)
        status.textContent = stale
          ? 'Mix r' + revision + ' changed since export r' + file.rev + '.'
          : 'WAV r' + file.rev + ' ready · ' + file.label;
    }
    if (!supported)
      status.textContent = 'Open this page over localhost or HTTPS in Chrome to try file export.';
  }
  async function release(old) {
    if (!old) return;
    if (old.url) URL.revokeObjectURL(old.url);
    try {
      // A stalled file system must not trap the controls in the cancelling state.
      let deadline;
      try {
        await Promise.race([
          remove(old.name),
          new Promise((_, reject) => {
            deadline = setTimeout(() => reject(Error('Cleanup deferred')), 1200);
          }),
        ]);
      } finally {
        clearTimeout(deadline);
      }
    } catch {
      status.textContent = 'Temporary file cleanup will retry at next launch.';
    } finally {
      old.unlock();
    }
  }
  document.addEventListener('liveSnapshot', (e) => {
    snapshot = e.detail;
    if (snapshot && snapshot.key !== lastKey) {
      lastKey = snapshot.key;
      revision++;
      if (file) file.notice = false;
    }
    display();
  });
  size.onchange = display;
  button.onclick = () => {
    if (button.disabled) return;
    const { lanes, total, label } = snapshot,
      rev = revision,
      delay = +speed.value,
      frames = +size.value;
    const current = (job = { name: prefix + crypto.randomUUID(), rev, label });
    stop.disabled = false;
    display();
    meter.max = total;
    meter.value = 0;
    status.textContent = 'Preparing local files for r' + rev + '…';
    navigator.locks
      .request(current.name, async () => {
        const hold = new Promise((resolve) => (current.unlock = resolve));
        async function finish(message, result) {
          if (current.ending) return;
          current.ending = true;
          clearTimeout(current.timer);
          stop.disabled = true;
          if (current.worker)
            current.worker.onmessage = current.worker.onerror = current.worker.onmessageerror = null;
          current.worker?.terminate();
          if (result && !current.cancelled && !disposed) {
            const old = file;
            file = current;
            file.url = URL.createObjectURL(result.file);
            link.href = file.url;
            await release(old);
          } else {
            meter.value = 0;
            if (file) file.notice = true;
            status.textContent = message;
            await release(current);
          }
          job = null;
          display();
        }
        current.finish = finish;
        try {
          if (current.cancelled || disposed) await finish('Cancelled.');
          else {
            const worker = (current.worker = new Worker('export-worker.js?v=17'));
            worker.onerror = worker.onmessageerror = () =>
              finish('Export worker failed. Try Chrome over localhost or HTTPS.');
            worker.onmessage = ({ data }) => {
              if (data.type === 'waiting') {
                if (!current.cancelled)
                  status.textContent =
                    'r' +
                    rev +
                    ' · Waiting for write ' +
                    data.index +
                    ' of ' +
                    Math.ceil(total / frames);
              } else if (data.type === 'progress') {
                meter.value = data.written;
                if (!current.cancelled)
                  status.textContent =
                    'Rendering r' +
                    rev +
                    ' · Block ' +
                    data.index +
                    ' of ' +
                    Math.ceil(total / frames) +
                    ' written';
              } else if (data.type === 'done') finish('Cancelled.', data);
              else
                finish(
                  data.type === 'cancelled'
                    ? 'Cancelled. Temporary files removed.'
                    : 'Export failed. ' + data.message,
                );
            };
            startExport(worker, { name: current.name, lanes, total, size: frames, delay });
            const handle = worker.onmessage;
            worker.onmessage = (event) => {
              if (current.ending || job !== current) return;
              if (!current.cancelled) arm(current);
              try {
                handle(event);
              } catch {
                finish('Export failed during audio transfer. Try again.');
              }
            };
            arm(current);
          }
        } catch (e) {
          await finish('Could not start export. ' + e.message);
        }
        return hold;
      })
      .catch(() => {
        if (job === current) job = null;
        status.textContent = 'Could not reserve local storage.';
        display();
      });
  };
  stop.onclick = () => {
    if (!job || job.ending) return;
    job.cancelled = true;
    stop.disabled = true;
    status.textContent = 'Cancelling after the current write…';
    if (job.finish) arm(job);
    try {
      job.worker?.postMessage({ cancel: true });
    } catch {
      job.finish?.('Cancelled. Worker stopped.');
    }
  };
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    disposed = true;
    if (job) stop.click();
    if (file) release(file);
  });
  if (supported) {
    recover()
      .then((n) => {
        if (n) status.textContent = 'Removed ' + n + ' abandoned export' + (n === 1 ? '' : 's') + '.';
        // Retry once if the previous document was still releasing its lock.
        setTimeout(() => recover().catch(() => {}), 1500);
      })
      .catch(() => {
        status.textContent = 'Could not check temporary storage.';
      })
      .finally(() => {
        ready = true;
        display();
      });
  }
  display();
})();
