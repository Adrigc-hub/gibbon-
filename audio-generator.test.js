const assert = require('node:assert/strict');
const test = require('node:test');
const { generateSong, generateSound } = require('./audio-generator');

function assertWav(buffer, durationSeconds) {
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buffer.toString('ascii', 8, 12), 'WAVE');
  assert.equal(buffer.readUInt32LE(24), 22_050);
  assert.equal(buffer.readUInt16LE(22), 1);
  assert.equal(buffer.length, 44 + 22_050 * durationSeconds * 2);
  assert.ok(buffer.subarray(44).some((sample) => sample !== 0));
}

test('songs are original PCM WAV files with the requested duration', () => {
  const first = generateSong('bright piano and strings', 10, 1234);
  const repeat = generateSong('bright piano and strings', 10, 1234);
  const variation = generateSong('bright piano and strings', 10, 1235);

  assertWav(first, 10);
  assert.deepEqual(first, repeat);
  assert.notDeepEqual(first, variation);
});

test('sound effects are playable WAV files for each supported prompt family', () => {
  for (const prompt of ['bell chime', 'sci-fi laser', 'heavy impact', 'rain ambience', 'soft whoosh']) {
    assertWav(generateSound(prompt, 2, 5678), 2);
  }
});

test('generation rejects empty prompts and out-of-range durations', () => {
  assert.throws(() => generateSong('', 10), TypeError);
  assert.throws(() => generateSong('piano', 9), RangeError);
  assert.throws(() => generateSound('bell', 9), RangeError);
});
