(() => {
  const $ = (selector) => document.querySelector(selector);
  const icons = {
    Browser: 'M-8 -6H8V6H-8Z M-8 -2H8 M-5 -4h1',
    Caddy: 'M0 -8L7 -5V0Q6 6 0 8Q-6 6 -7 0V-5Z M-3 0l2 2 4 -5',
    'Next.js': 'M-6 6V-6L6 6V-6',
    PostgreSQL: 'M-7 -5C-7 -9 7 -9 7 -5S-7 -1 -7 -5V5C-7 9 7 9 7 5V-5 M-7 0C-7 4 7 4 7 0',
    Express: 'M-3 -5L-8 0 -3 5 M3 -5L8 0 3 5 M1 -7L-1 7',
    'Audio files': 'M-8 -2V2 M-4 -6V6 M0 -8V8 M4 -4V4 M8 -2V2',
    'GitHub Actions': 'M-6 -6V6L6 0Z M-9 0A9 9 0 1 0 9 0',
    'Amazon ECR': 'M0 -8L8 -4V4L0 8 -8 4V-4Z M-8 -4L0 0 8 -4 M0 0V8',
    'AWS SSM': 'M-8 -7H8V7H-8Z M-5 -3L-2 0 -5 3 M0 3H5',
    EC2: 'M-6 -6H6V6H-6Z M-3 -9V-6 M3 -9V-6 M-3 6V9 M3 6V9 M-9 0H-6 M6 0H9',
    Migration: 'M-8 -4H7L3 -8 M8 4H-7L-3 8',
    Readiness: 'M-9 0H-5L-2 -7 2 7 5 0H9',
  };
  const runtime = [
    ['Browser', 'Audio player'],
    ['Caddy', 'HTTPS'],
    ['Next.js', 'Studio page'],
    ['PostgreSQL', 'Session + owner'],
    ['Express', 'Private API'],
    ['Audio files', 'WAV on disk'],
  ];
  const delivery = [
    ['GitHub Actions', 'CI + OIDC'],
    ['Amazon ECR', 'Image registry'],
    ['AWS SSM', 'Run Command'],
    ['Next.js', 'Candidate web'],
    ['Migration', 'PostgreSQL'],
    ['EC2', 'Pull image'],
    ['Express', 'Candidate API'],
    ['Readiness', 'HTTP + internal'],
    ['Caddy', 'Switch traffic'],
  ];
  const request = [
    [
      0,
      'Open Studio',
      'The browser connects to the host’s Elastic IP over HTTPS. Audio capture and local drafts can stay in the browser.',
    ],
    [
      1,
      'Route the page',
      'Caddy terminates TLS and forwards the Studio page request to the active web container.',
    ],
    [
      2,
      'Render the interface',
      'Next.js serves the player. Its container has no recording volume or direct database access.',
    ],
    [
      1,
      'Return the page',
      'The HTML travels back through Caddy. The recording itself is a separate request.',
    ],
    [
      0,
      'Seek into a recording',
      'The listener presses play on a private account recording. The browser requests a byte range of the WAV.',
    ],
    [
      1,
      'Route the audio',
      'The /api path goes directly to Express. Audio bytes bypass the Next.js container.',
    ],
    [
      4,
      'Check access',
      'Express receives the session cookie and looks up the requested recording for the signed-in account.',
    ],
    [
      3,
      'Resolve ownership',
      'PostgreSQL holds sessions and recording metadata. If the account does not own the recording, the request ends with a 404.',
    ],
    [
      4,
      'Select the file',
      'With ownership confirmed, Express can resolve the stored audio file. The client never chooses a filesystem path.',
    ],
    [
      5,
      'Read the requested bytes',
      'The API reads the requested slice from the mounted recordings directory on encrypted EBS storage.',
    ],
    [
      4,
      'Send partial content',
      'For a valid, satisfiable range, Express returns HTTP 206 and describes the byte interval in Content-Range.',
    ],
    [1, 'Proxy the response', 'Caddy streams the response over the existing HTTPS connection.'],
    [
      0,
      'Start playback',
      'The player can decode the returned bytes and request another range when the listener seeks again.',
    ],
  ];
  const release = [
    [
      0,
      'Verify the commit',
      'GitHub Actions runs checks and uses OIDC to assume an AWS role with temporary credentials.',
    ],
    [
      1,
      'Tag the image',
      'The job publishes a container image tagged with the commit SHA. That tag identifies the release to install.',
    ],
    [
      2,
      'Dispatch the release',
      'GitHub Actions invokes a Systems Manager document on the studio host. The job tracks the command result.',
    ],
    [
      5,
      'Pull the candidate',
      'The EC2 host pulls the selected image from ECR. The existing application is still serving traffic.',
    ],
    [
      4,
      'Migrate first',
      'A one-off container applies database migrations and runs release checks. The previous API must still work with the updated schema.',
    ],
    [
      3,
      'Test the alternate port',
      'Next.js starts on the unused web port. The script checks pages, a codec asset and an expected 404 before switching any traffic.',
    ],
    [
      6,
      'Replace the API',
      'The script stops the old API and retains its container. The candidate takes the same port, so API requests can briefly fail.',
    ],
  ];
  const flows = [
    request,
    [
      ...release,
      [
        7,
        'Verify readiness',
        'An unauthenticated HTTP 401 confirms that the protected endpoint responds. An in-container check must also pass.',
      ],
      [
        8,
        'Switch web traffic',
        'Caddy reloads its configuration to serve the candidate web port. The script removes the previous web container after the switch.',
      ],
    ],
    [
      ...release,
      [
        7,
        'Readiness fails',
        'The endpoint responds with 401, but the internal check keeps failing. After 30 attempts, the script abandons the candidate. Caddy still points at the old web version.',
        true,
      ],
      [
        6,
        'Restore the previous API',
        'The script removes the failed API container and starts the previous one. The release exits with an error. Database changes stay in place.',
      ],
    ],
  ];
  let mode = 0,
    index = 0,
    timer;
  const modes = document.querySelectorAll('.routes button');
  const network = $('#network');
  const narrow = matchMedia('(max-width: 560px)');
  narrow.addEventListener('change', () => draw());
  function draw() {
    const flow = flows[mode],
      [id, title, copy, failed] = flow[index];
    const nodes = (mode ? delivery : runtime).slice();
    if (mode === 2) {
      nodes[8] = ['Caddy', 'Keep old web'];
      if (index === 8) nodes[6] = ['Express', 'Previous API'];
    }
    const small = narrow.matches;
    const mobile = mode
      ? [
          [0, 0],
          [1, 0],
          [1, 1],
          [1, 2],
          [0, 2],
          [0, 1],
          [1, 3],
          [0, 3],
          [0, 4],
        ]
      : [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 3],
          [0, 2],
          [1, 2],
        ];
    const coords = (n) =>
      small
        ? [74 + 156 * mobile[n][0], 42 + 86 * mobile[n][1]]
        : [74 + 156 * (n % 3), 50 + 102 * Math.floor(n / 3)];
    const edges = mode
      ? [
          [0, 1],
          [1, 2],
          [2, 5],
          [5, 4],
          [4, 3],
          [3, 6],
          [6, 7],
          [7, 8],
        ]
      : [
          [0, 1],
          [1, 2],
          [1, 4],
          [4, 3],
          [4, 5],
        ];
    const visited = flow.slice(0, index).map((s) => s[0]);
    const previous = visited.at(-1);
    network.setAttribute(
      'viewBox',
      small ? (mode ? '0 0 304 430' : '0 0 304 344') : mode ? '0 0 460 306' : '0 0 460 206',
    );
    network.setAttribute(
      'aria-label',
      nodes.map((n) => n.join(' · ')).join(', ') + '. Current step: ' + title,
    );
    const frame = small
      ? mode
        ? 'M4 85H151V171H300V427H4Z'
        : 'M4 85H300V341H4Z'
      : mode
        ? 'M9 97H451V300H9Z'
        : 'M145 8H451V197H9V108H145Z';
    let markup =
      '<path class="boundary" d="' +
      frame +
      '"/>' +
      edges
        .map(([a, b]) => {
          const [x, y] = coords(a),
            [u, v] = coords(b);
          return '<line x1="' + x + '" y1="' + y + '" x2="' + u + '" y2="' + v + '"/>';
        })
        .join('');
    if (index) {
      const [x, y] = coords(previous),
        [u, v] = coords(id);
      const dx = Math.sign(u - x) * (Math.abs(u - x) / 2 - 62),
        dy = Math.sign(v - y) * (Math.abs(v - y) / 2 - 31);
      const cx = (x + u) / 2,
        cy = (y + v) / 2;
      markup += '<line class="path" x1="' + x + '" y1="' + y + '" x2="' + u + '" y2="' + v + '"/>';
      markup +=
        '<path transform="translate(' +
        cx +
        ' ' +
        cy +
        ') rotate(' +
        (Math.atan2(v - y, u - x) * 180) / Math.PI +
        ')" d="M-5 -6 L3 0 -5 6" stroke="#d1f2b6" stroke-width="3" fill="none"/>';
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        markup +=
          '<circle r="4" fill="#ffbd70"><animateMotion dur="1s" repeatCount="2" fill="freeze" path="M' +
          (cx - dx) +
          ' ' +
          (cy - dy) +
          ' L' +
          (cx + dx) +
          ' ' +
          (cy + dy) +
          '"/></circle>';
      }
    }
    network.innerHTML =
      markup +
      nodes
        .map(([name, sub], i) => {
          const [x, y] = coords(i);
          const state = i === id ? (failed ? 'now bad' : 'now') : visited.includes(i) ? 'visited' : '';
          return (
            '<g data-node="' +
            i +
            '" tabindex="0" role="button" aria-label="Jump to ' +
            name +
            '" class="' +
            state +
            '" transform="translate(' +
            x +
            ' ' +
            y +
            ')"><rect x="-62" y="-31" width="124" height="62" rx="10"/><path class="symbol" transform="translate(0 -18)" d="' +
            icons[name] +
            '"/><text y="5">' +
            name +
            '</text><text class="sub" y="21">' +
            sub +
            '</text></g>'
          );
        })
        .join('');
    $('#scope').textContent = mode
      ? 'Release · dashed boundary = EC2 host'
      : 'Runtime · dashed boundary = EC2 host';
    $('#position').textContent =
      'Step ' + (index + 1) + ' of ' + flow.length + ' · ' + (failed ? 'Failed' : nodes[id][0]);
    $('#event').textContent = title;
    $('#explain').textContent = copy;
    $('#breakRelease').hidden = mode !== 1 || index >= 8;
    $('#breakRelease').textContent = 'Inject readiness failure';
    $('#skip').textContent = 'Fault armed · Jump to check';
    $('#skip').hidden = mode !== 2 || index >= 7;
    $('#back').disabled = !index;
    $('#forward').disabled = index === flow.length - 1;
    $('#run').textContent = timer
      ? 'Pause'
      : index === flow.length - 1
        ? 'Replay'
        : index === 7 && mode === 2
          ? 'Roll back'
          : index
            ? 'Resume'
            : 'Run flow';
    [...$('#timeline').children].forEach((b, i) => {
      b.classList.toggle('done', i < index);
      b.setAttribute('aria-current', i === index ? 'step' : 'false');
    });
  }
  function jump(i) {
    clearInterval(timer);
    timer = null;
    index = i;
    draw();
  }
  function select(i, at = 0, keepRunning = false) {
    mode = i;
    modes.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    $('#timeline').replaceChildren(
      ...flows[i].map(([, title], j) => {
        const b = document.createElement('button');
        b.title = j + 1 + ' · ' + title;
        b.setAttribute('aria-label', b.title);
        b.onclick = () => jump(j);
        return b;
      }),
    );
    if (keepRunning) draw();
    else jump(at);
  }
  modes.forEach((b, i) => (b.onclick = () => select(i)));
  $('#breakRelease').onclick = () => {
    select(2, index, Boolean(timer));
  };
  function inspect(e) {
    const node = e.target.closest('[data-node]');
    if (!node) return;
    const id = Number(node.dataset.node),
      flow = flows[mode];
    if (mode === 2 && id === 8) {
      jump(7);
      return;
    }
    const next = flow.findIndex((item, i) => item[0] === id && i > index);
    const target = next < 0 ? flow.findIndex((item) => item[0] === id) : next;
    if (target >= 0) jump(target);
    if (e.type === 'keydown') network.querySelector('[data-node="' + id + '"]')?.focus();
  }
  network.addEventListener('click', inspect);
  network.addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      inspect(e);
    }
  });
  $('#skip').onclick = () => jump(7);
  $('#back').onclick = () => jump(index - 1);
  $('#forward').onclick = () => jump(index + 1);
  $('#run').onclick = () => {
    if (timer) return jump(index);
    const last = flows[mode].length - 1;
    index = index === last ? 0 : index + 1;
    animate();
  };
  function animate() {
    const last = flows[mode].length - 1;
    if (index < last && !(mode === 2 && index === 7))
      timer = setInterval(
        () => {
          if (mode === 2 && index === 6) jump(7);
          else if (index + 1 === last) jump(last);
          else {
            index++;
            draw();
          }
        },
        Number($('#pace').value),
      );
    draw();
  }
  $('#pace').onchange = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      animate();
    }
  };
  document.addEventListener('layerchange', (e) => {
    if (e.detail !== 'cloud' && timer) jump(index);
  });
  select(0);
})();
