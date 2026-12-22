const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createCatalogAudio,
  isLicensedWav,
  remixWav,
  selectLicensedWavs
} = require('./audio-catalog');

function createTestWav(durationSeconds = 5, sampleRate = 44_100) {
  const sampleCount = durationSeconds * sampleRate;
  const dataLength = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataLength);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataLength, 40);
  for (let index = 0; index < sampleCount; index += 1) {
    buffer.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * index / sampleRate) * 12_000), 44 + index * 2);
  }
  return buffer;
}

function createAsset(overrides = {}) {
  return {
    title: 'Open piano loop',
    creator: 'Open Creator',
    license: 'cc0',
    license_url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    filetype: 'wav',
    filesize: 1000,
    url: 'https://upload.wikimedia.org/audio/open-loop.wav',
    foreign_landing_url: 'https://commons.wikimedia.org/wiki/File:Open_loop.wav',
    ...overrides
  };
}

function assertWav(buffer, durationSeconds) {
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buffer.toString('ascii', 8, 12), 'WAVE');
  assert.equal(buffer.readUInt32LE(24), 22_050);
  assert.equal(buffer.readUInt16LE(22), 1);
  assert.equal(buffer.length, 44 + 22_050 * durationSeconds * 2);
  assert.ok(buffer.subarray(44).some((sample) => sample !== 0));
}

test('only HTTPS CC0 or public-domain WAVs from supported providers are eligible', () => {
  const results = [
    createAsset(),
    createAsset({ license: 'pdm', url: 'https://cdn.freesound.org/sounds/example.wav' }),
    createAsset({ license: 'by' }),
    createAsset({ filetype: 'mp3' }),
    createAsset({ url: 'http://upload.wikimedia.org/audio/track.wav' }),
    createAsset({ url: 'https://example.com/track.wav' })
  ];
  assert.equal(isLicensedWav(results[0]), true);
  assert.deepEqual(selectLicensedWavs(results).map((asset) => asset.license), ['cc0', 'pdm']);
});

test('licensed WAV clips are trimmed, crossfaded, and resampled to the requested output length', () => {
  const input = createTestWav(5, 44_100);
  const first = remixWav(input, 10, 3, 4321);
  const repeat = remixWav(input, 10, 3, 4321);
  assertWav(first, 10);
  assert.deepEqual(first, repeat);
});

test('catalog search requests only CC0/public-domain WAV music and returns source attribution', async () => {
  const originalClientId = process.env.OPENVERSE_CLIENT_ID;
  const originalClientSecret = process.env.OPENVERSE_CLIENT_SECRET;
  process.env.OPENVERSE_CLIENT_ID = 'test-client';
  process.env.OPENVERSE_CLIENT_SECRET = 'fake';
  const sourceWav = createTestWav();
  const asset = createAsset();
  const requested = [];
  const fetchFn = async (url, options = {}) => {
    const requestUrl = new URL(url);
    requested.push({ url: requestUrl, options });
    if (requestUrl.pathname.endsWith('/auth_tokens/token/')) {
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        headers: { 'content-type': 'application/json' }
      });
    }
    if (requestUrl.pathname.endsWith('/audio/')) {
      return new Response(JSON.stringify({ results: [asset] }), {
        headers: { 'content-type': 'application/json' }
      });
    }
    return new Response(sourceWav, { headers: { 'content-length': `${sourceWav.length}` } });
  };

  try {
    const result = await createCatalogAudio('gentle piano music', 'music', 10, 123, fetchFn);
    assertWav(result.audio, 10);
    assert.equal(result.source.title, 'Open piano loop');
    const searchRequest = requested.find(({ url }) => url.pathname.endsWith('/audio/'));
    assert.equal(searchRequest.url.searchParams.get('license'), 'cc0,pdm');
    assert.equal(searchRequest.url.searchParams.get('extension'), 'wav');
    assert.equal(searchRequest.url.searchParams.get('categories'), 'music');
    assert.equal(searchRequest.options.headers.Authorization, 'Bearer t');
  } finally {
    if (originalClientId === undefined) delete process.env.OPENVERSE_CLIENT_ID;
    else process.env.OPENVERSE_CLIENT_ID = originalClientId;
    if (originalClientSecret === undefined) delete process.env.OPENVERSE_CLIENT_SECRET;
    else process.env.OPENVERSE_CLIENT_SECRET = originalClientSecret;
  }
});

test('mixer rejects malformed WAV files', () => {
  assert.throws(() => remixWav(Buffer.from('not audio'), 10), /valid WAV/);
});
