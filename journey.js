(() => {
  const buttons = [...document.querySelectorAll('.milestones button')];
  const entries = [...document.querySelectorAll('.milestone article')];
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        entries.forEach((item, j) => {
          item.hidden = i !== j;
          buttons[j].setAttribute('aria-pressed', String(i === j));
        });
      }),
  );
  const $ = (id) => document.getElementById(id),
    clip = $('reviewClip'),
    slider = $('stamp'),
    note = $('guestNote'),
    dlg = $('gallery');
  let from, to, frame;
  function update(t) {
    slider.value = t;
    $('timeLabel').textContent = Number(slider.value).toFixed(2) + ' s';
  }
  function stop() {
    cancelAnimationFrame(frame);
    clip.pause();
    $('playRange').textContent = 'Play selection';
  }
  function setCreator(on) {
    stop();
    $('reviewForm').hidden = on;
    $('creator').hidden = !on;
    slider.disabled = on;
    clip.controls = !on;
    clip.hidden = on;
  }
  function setTime(t) {
    update(t);
    if (clip.readyState) clip.currentTime = Number(slider.value);
  }
  clip.onloadedmetadata = () => setTime(slider.value);
  clip.ontimeupdate = () => {
    if (!slider.disabled && dlg.open && !$('reviewLab').hidden) update(clip.currentTime);
  };
  slider.oninput = () => {
    stop();
    setTime(slider.value);
  };
  note.oninput = () => note.setCustomValidity('');
  $('reviewForm').onsubmit = (e) => {
    e.preventDefault();
    if (!note.value.trim()) {
      note.setCustomValidity('Write a short note first.');
      note.reportValidity();
      return;
    }
    setCreator(true);
    const t = Number(slider.value),
      duration = clip.duration || 5.09;
    from = Math.max(0, t - 1.5);
    to = Math.min(duration, t + 1.5);
    $('focusRange').style.left = (from / duration) * 100 + '%';
    $('focusRange').style.width = ((to - from) / duration) * 100 + '%';
    $('pin').style.left = (t / duration) * 100 + '%';
    $('noteText').textContent = note.value;
    $('rangeText').textContent =
      'Suggested range · ' +
      from.toFixed(2) +
      '–' +
      to.toFixed(2) +
      ' s. Re-record just this passage to keep later cues in place.';
    $('playRange').focus();
  };
  $('playRange').onclick = async () => {
    if (!clip.paused) {
      stop();
      return;
    }
    try {
      clip.currentTime = from;
      await clip.play();
      $('playRange').textContent = 'Stop';
      const watch = () => {
        if (clip.currentTime >= to || clip.paused) stop();
        else frame = requestAnimationFrame(watch);
      };
      watch();
    } catch {
      stop();
    }
  };
  $('editNote').onclick = () => {
    setCreator(false);
    setTime(slider.value);
    note.focus();
  };
  function view(active) {
    stop();
    $('reviewLab').hidden = !active;
    $('screens').hidden = active;
    if (active) {
      $('galleryTitle').textContent = 'Try a timestamped review';
      clip.preload = 'metadata';
      setTime(slider.value);
    }
  }
  dlg.addEventListener('tourchange', (event) => {
    $('backDemo').hidden = event.detail !== 'review';
    view(event.detail === 'review');
  });
  $('backDemo').onclick = () => view(true);
  $('seeShots').onclick = () => {
    view(false);
    dlg.dispatchEvent(new Event('showshots'));
    $('nextShot').focus();
  };
  dlg.addEventListener('close', () => {
    stop();
    setCreator(false);
    note.value = note.defaultValue;
    note.setCustomValidity('');
    setTime(2.5);
  });
})();
