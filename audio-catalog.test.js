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

test('only HTTPS CC0 or public-domain WAVs from Wikimedia Commons are eligible', () => {
  const results = [
    createAsset(),
    createAsset({ license: 'pdm' }),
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

test('Commons search needs no credentials and returns licensed WAV source attribution', async () => {
  const sourceWav = createTestWav();
  const page = {
    title: 'File:Open piano loop.wav',
    imageinfo: [{
      url: 'https://upload.wikimedia.org/audio/open-loop.wav',
      mime: 'audio/wav',
      size: 1000,
      extmetadata: {
        LicenseShortName: { value: 'CC0' },
        LicenseUrl: { value: 'https://creativecommons.org/publicdomain/zero/1.0/' },
        Artist: { value: '<a href="https://commons.wikimedia.org/wiki/User:Creator">Open Creator</a>' }
      }
    }]
  };
  const requested = [];
  const fetchFn = async (url, options = {}) => {
    const requestUrl = new URL(url);
    requested.push({ url: requestUrl, options });
    if (requestUrl.hostname === 'commons.wikimedia.org') {
      return new Response(JSON.stringify({ query: { pages: [
        {
          ...page,
          imageinfo: [{
            ...page.imageinfo[0],
            extmetadata: { LicenseShortName: { value: 'CC BY 4.0' } }
          }]
        },
        page
      ] } }), {
        headers: { 'content-type': 'application/json' }
      });
    }
    return new Response(sourceWav, { headers: { 'content-length': `${sourceWav.length}` } });
  };

  const result = await createCatalogAudio('gentle piano music', 'music', 10, 123, fetchFn);
  assertWav(result.audio, 10);
  assert.equal(result.source.title, 'Open piano loop.wav');
  assert.equal(result.source.creator, 'Open Creator');
  assert.equal(result.source.license, 'cc0');
  const searchRequest = requested[0];
  assert.equal(searchRequest.url.hostname, 'commons.wikimedia.org');
  assert.equal(searchRequest.url.searchParams.get('action'), 'query');
  assert.match(searchRequest.url.searchParams.get('gsrsearch'), /gentle piano music filemime:audio\/wav/);
  assert.equal(searchRequest.url.searchParams.get('iiprop'), 'url|mime|size|extmetadata');
  assert.equal(searchRequest.options.headers?.Authorization, undefined);
  assert.match(searchRequest.options.headers['User-Agent'], /^GibbonDiscordBot\//);
  assert.match(requested[1].options.headers['User-Agent'], /^GibbonDiscordBot\//);
});

test('mixer rejects malformed WAV files', () => {
  assert.throws(() => remixWav(Buffer.from('not audio'), 10), /valid WAV/);
});
