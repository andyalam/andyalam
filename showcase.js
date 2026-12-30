(() => {
  const $ = (id) => document.getElementById(id);
  const paths = {
    create: [
      [
        'voice',
        'Clear Voice',
        'Compare the original recording with noise reduction and optional trimming.',
      ],
      [
        'multi',
        'Multitrack Studio',
        'Three sources share a timeline. The selected track has its own cleanup controls.',
      ],
      [
        'automation',
        'Volume automation',
        'Adjust one passage without changing the level of the whole track.',
      ],
      ['effects', 'Effects rack', 'Keep processing settings editable until the mix is exported.'],
    ],
    review: [
      [
        'review',
        'Timestamped feedback',
        'A guest pauses at 2.5 seconds and drafts a note. The guest gets a rendered mix while the source tracks stay private.',
      ],
      [
        'dashboard',
        'Studio dashboard',
        'Return to a local draft or check feedback on a shared recording.',
      ],
      [
        'workspaces',
        'Shared workspace',
        'The owner has invited an editor and shared a versioned project. A separate guest review link exposes only the rendered mix.',
      ],
    ],
    publish: [
      ['profile', 'Creator profile', 'Feature a recording and collect public episodes into a series.'],
      [
        'rss',
        'Podcast distribution',
        'Listeners can play the series here or subscribe to its RSS feed.',
      ],
      [
        'publish',
        'Publishing controls',
        'Choose visibility, profile placement and whether other sites can embed the recording.',
      ],
      [
        'offer',
        'Membership sandbox',
        'The demo storefront pairs a free episode with a separate premium preview. No payments are taken.',
      ],
    ],
  };
  let tour, index;
  const dialog = $('gallery');
  function show(i) {
    index = (i + tour.length) % tour.length;
    const [file, title, caption] = tour[index];
    $('galleryTitle').textContent = index + 1 + ' / ' + tour.length + '  ·  ' + title;
    $('galleryCopy').textContent = caption;
    $('large').href = $('screenShot').src = file + '.jpg';
    $('screenShot').alt = title + ' — TakeGrove sample screen';
  }
  document.querySelectorAll('.tour').forEach(
    (btn) =>
      (btn.onclick = () => {
        tour = paths[btn.dataset.tour];
        show(0);
        dialog.dispatchEvent(new CustomEvent('tourchange', { detail: btn.dataset.tour }));
        dialog.showModal();
      }),
  );
  dialog.addEventListener('showshots', () => show(0));
  $('closeTour').onclick = () => dialog.close();
  $('nextShot').onclick = () => show(index + 1);
  $('prevShot').onclick = () => show(index - 1);
  dialog.addEventListener('keydown', (e) => {
    if ($('screens').hidden) return;
    if (e.key === 'ArrowRight') show(index + 1);
    if (e.key === 'ArrowLeft') show(index - 1);
  });
  dialog.onclick = (e) => {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  };
  const buttons = [...document.querySelectorAll('.layers button')];
  function select(id) {
    buttons.forEach((button) => {
      const panel = $(button.getAttribute('aria-controls'));
      panel.hidden = panel.id !== id;
      button.setAttribute('aria-pressed', String(!panel.hidden));
    });
    document.dispatchEvent(new CustomEvent('layerchange', { detail: id }));
  }
  buttons.forEach((btn) => (btn.onclick = () => select(btn.getAttribute('aria-controls'))));
  document.querySelectorAll('[data-layer]').forEach(
    (b) =>
      (b.onclick = () => {
        const id = b.dataset.layer;
        select(id);
        if (id === 'cloud') document.querySelector('.routes button:nth-child(2)').click();
        $('systems').scrollIntoView();
        document.querySelector('.layers [aria-pressed=true]').focus({ preventScroll: true });
      }),
  );
  // Small waveform illustrations for the tour cards.
  document.querySelectorAll('.miniWave').forEach((el) => {
    const n = Number(el.dataset.w);
    for (let i = 0; i < 62; i++) {
      const bar = document.createElement('i');
      const bump = Math.abs(Math.sin(i * 0.18 + n) * Math.cos(i * 0.085 + n * 3));
      bar.style.height = 7 + 87 * bump * (0.72 + 0.28 * Math.sin(i * 31.94)) + '%';
      el.append(bar);
    }
  });
})();
