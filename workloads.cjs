const { sumTracks, clipGain } = require('./mixer.js');
const { compare, verify, fixture } = require('./windowed.js')(sumTracks, clipGain);
const voice = new Int16Array(
  Uint8Array.from(require('node:fs').readFileSync('original.wav').subarray(44)).buffer,
);
const tracks = fixture(voice, 3, 44100 * 5, 1);
tracks[1].offset = 193;
tracks[2].muted = true;
tracks[0].clips.reverse();
for (const size of [1, 219, 220, 221, 8191, 32768, 300000]) verify(tracks, 44100 * 5, size);
console.log('Seven boundary checks passed', process.version);
for (const [n, m] of [
  [3, 5],
  [6, 10],
  [2, 30],
])
  console.log(compare(voice, n, m * 60 * 44100, 32768));
for (const mode of ['fixed', 'fades', 'curve'])
  console.log(compare(voice, 3, 44100 * 300, 32768, 5, mode));
