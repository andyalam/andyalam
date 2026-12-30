// Old mix-UUID directories had no ownership protocol. Never reclaim them on startup.
(() => {
  const panel = document.getElementById('legacyExports'),
    list = document.getElementById('oldJobs'),
    message = document.getElementById('oldNotice');
  if (
    !isSecureContext ||
    location.protocol === 'file:' ||
    !navigator.locks ||
    !navigator.storage?.getDirectory
  )
    return;
  const legacy = /^mix-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const allowed = new Set(['lane0', 'lane1', 'mix.wav']);
  async function inspect(dir) {
    const files = [];
    for await (const [key, handle] of dir.entries()) {
      if (handle.kind !== 'file' || !allowed.has(key)) return;
      const f = await handle.getFile();
      if (!f.lastModified || Date.now() - f.lastModified < 86400000) return;
      if (key === 'mix.wav' && f.size) {
        if (f.size !== 448982) return;
        const head = await f.slice(0, 12).text();
        if (!head.startsWith('RIFF') || !head.endsWith('WAVE')) return;
      }
      if (key !== 'mix.wav') {
        const expected = key === 'lane0' ? [448938, 302526] : [1058400, 448938];
        if (!expected.includes(f.size) && !(f.size % 131072 === 0 && f.size < Math.max(...expected)))
          return;
      }
      files.push([key, f.size, f.lastModified]);
    }
    if (!files.length) return;
    files.sort();
    return {
      files,
      stamp: JSON.stringify(files),
      time: Math.max(...files.map((f) => f[2])),
      bytes: files.reduce((n, f) => n + f[1], 0),
    };
  }
  async function scan() {
    const root = await navigator.storage.getDirectory();
    for await (const [name, dir] of root.entries()) {
      if (dir.kind !== 'directory' || !legacy.test(name)) continue;
      let record;
      try {
        record = await inspect(dir);
      } catch {
        continue;
      }
      if (!record) continue;
      panel.hidden = false;
      const row = document.createElement('div'),
        button = document.createElement('button');
      const label =
        new Date(record.time).toLocaleString() +
        ' · ' +
        Math.ceil(record.bytes / 1024) +
        ' KiB · ' +
        name.slice(4, 12);
      row.textContent = label;
      button.textContent = 'Remove…';
      button.onclick = async () => {
        if (
          !confirm(
            'Permanently remove the older local export ' +
              label +
              '? Close all older portfolio tabs and save any WAV you need first.',
          )
        )
          return;
        button.disabled = true;
        try {
          await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
            if (!lock) throw Error('Busy');
            const live = await root.getDirectoryHandle(name);
            if (!(await live.isSameEntry(dir)) || (await inspect(live))?.stamp !== record.stamp)
              throw Error('Changed');
            // Delete only reviewed files. Never recursively delete an unknown directory.
            for (const [key] of record.files) await live.removeEntry(key);
            await root.removeEntry(name);
            row.remove();
            message.textContent = 'Older export removed.';
          });
        } catch {
          message.textContent =
            'Cleanup stopped. The export may be in use or changed. Reload to review it again.';
        }
      };
      row.append(button);
      list.append(row);
    }
  }
  scan().catch(() => {});
})();
