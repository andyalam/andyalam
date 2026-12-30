const assert = require('node:assert/strict');
const { sumTracks, clipGain } = require('../mixer.js');
const { verify, fixture, stream } = require('../windowed.js')(sumTracks, clipGain);
let seed = 0x5eed;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * n);
};
const pcm = () => Int16Array.from({ length: 1024 }, () => rand(65536) - 32768);
const silence = fixture(new Int16Array(4), 2, 20);
assert.equal(verify(silence, 20, 3), 20);
assert.equal(verify([], 0, 1), 0);
const punch = fixture(Int16Array.of(100, 200, 300, 400), 1, 4);
punch[0].clips = [{ start: 0, end: 4, take: Int16Array.of(500, 600, 700, 800) }];
assert.equal(verify(punch, 4, 2), 4);
let first;
stream(punch, 4, 2, (block, base) => {
  if (base === 0) first = block[0];
});
assert.equal(first, Math.fround((500 * 80) / (100 * 32768)));
assert.throws(() => verify([{ ...punch[0], pan: 50 }], 4, 2), /mono/);
assert.throws(
  () => verify([{ ...punch[0], clips: [{ start: 0, end: 4, take: new Int16Array(2) }] }], 4, 2),
  /punch-in/,
);
for (let i = 0; i < 500; i++) {
  const tracks = fixture(pcm(), 1 + rand(6), 2048);
  for (const t of tracks) {
    t.muted = rand(5) === 0;
    t.solo = rand(8) === 0;
    t.volume = rand(180);
    t.offset = rand(300);
    t.clips = Array.from({ length: rand(10) }, () => {
      const start = rand(610),
        end = start + 1 + rand(400);
      return {
        start,
        end,
        fadeIn: rand(65),
        fadeOut: rand(65),
        take: rand(3) === 0 ? pcm() : undefined,
        curve:
          rand(2) && end - start > 1
            ? [
                { frame: start, gain: rand(100) },
                { frame: end - 1, gain: rand(130) },
              ]
            : undefined,
      };
    });
  }
  for (const width of [1, 17, 128, 1 + rand(2200)]) assert.equal(verify(tracks, 2048, width), 2048);
}
console.log(
  '500 seeded timelines × 4 block sizes, plus silence, empty, punch-in and rejection checks passed',
);
