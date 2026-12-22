const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const SAMPLE_RATE = 22_050;
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_SEARCH_RESULTS = 20;
const ALLOWED_AUDIO_HOST = 'wikimedia.org';
const USER_AGENT = 'GibbonDiscordBot/1.0 (https://github.com/Adrigc-hub/gibbon-)';

class AudioCatalogError extends Error {
  constructor(message, userMessage = message, options = {}) {
    super(message, options);
    this.name = 'AudioCatalogError';
    this.userMessage = userMessage;
  }
}

function validatePromptAndDuration(prompt, durationSeconds, category) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 500) {
    throw new TypeError('Prompt must contain between 1 and 500 characters.');
  }
  const maxDuration = category === 'music' ? 30 : 8;
  const minDuration = category === 'music' ? 10 : 1;
  if (!Number.isInteger(durationSeconds) || durationSeconds < minDuration || durationSeconds > maxDuration) {
    throw new RangeError(`Duration must be between ${minDuration} and ${maxDuration} seconds.`);
  }
  if (!['music', 'sound_effect'].includes(category)) {
    throw new TypeError('Audio category must be music or sound_effect.');
  }
}

function isAllowedHost(hostname) {
  const host = hostname.toLowerCase();
  return host === ALLOWED_AUDIO_HOST || host.endsWith(`.${ALLOWED_AUDIO_HOST}`);
}

function isLicensedWav(asset) {
  if (!asset || !['cc0', 'pdm'].includes(String(asset.license).toLowerCase())) return false;
  if (String(asset.filetype).toLowerCase() !== 'wav') return false;
  if (Number.isFinite(asset.filesize) && (asset.filesize <= 0 || asset.filesize > MAX_SOURCE_BYTES)) return false;
  try {
    const fileUrl = new URL(asset.url);
    const landingUrl = new URL(asset.foreign_landing_url);
    return fileUrl.protocol === 'https:' && isAllowedHost(fileUrl.hostname) &&
      landingUrl.protocol === 'https:' && Boolean(asset.title);
  } catch {
    return false;
  }
}

function selectLicensedWavs(results) {
  return (Array.isArray(results) ? results : []).filter(isLicensedWav);
}

function metadataText(metadata) {
  return String(metadata?.value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCommonsPage(page) {
  const info = page?.imageinfo?.[0];
  if (!page?.title || !info) return null;
  const extmetadata = info.extmetadata || {};
  const licenseName = metadataText(extmetadata.LicenseShortName).toLowerCase();
  let license;
  if (licenseName === 'cc0') license = 'cc0';
  else if (['public domain', 'public domain mark', 'pdm', 'pd'].includes(licenseName)) license = 'pdm';
  else return null;

  const title = page.title.replace(/^File:/i, '');
  return {
    title,
    creator: metadataText(extmetadata.Artist) || 'Unknown creator',
    license,
    license_url: metadataText(extmetadata.LicenseUrl) ||
      (license === 'cc0'
        ? 'https://creativecommons.org/publicdomain/zero/1.0/'
        : 'https://creativecommons.org/publicdomain/mark/1.0/'),
    filetype: info.mime === 'audio/wav' || info.mime === 'audio/x-wav' ? 'wav' : '',
    filesize: info.size,
    url: info.url,
    foreign_landing_url: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
  };
}

async function readResponseLimited(response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_SOURCE_BYTES) {
    throw new AudioCatalogError('Wikimedia Commons audio file exceeds the download size limit.');
  }
  if (!response.body?.getReader) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > MAX_SOURCE_BYTES) throw new AudioCatalogError('Wikimedia Commons audio file exceeds the download size limit.');
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_SOURCE_BYTES) {
      await reader.cancel();
      throw new AudioCatalogError('Wikimedia Commons audio file exceeds the download size limit.');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, totalBytes);
}

async function downloadWav(asset, fetchFn) {
  let currentUrl = new URL(asset.url);
  for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
    if (currentUrl.protocol !== 'https:' || !isAllowedHost(currentUrl.hostname)) {
      throw new AudioCatalogError('Audio source host is not allowed.');
    }
    const response = await fetchFn(currentUrl, {
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15_000)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      if (!location || redirectCount === 3) throw new AudioCatalogError('Audio source redirect is invalid.');
      currentUrl = new URL(location, currentUrl);
      continue;
    }
    if (!response.ok) throw new AudioCatalogError(`Audio source returned status ${response.status}.`);
    return readResponseLimited(response);
  }
  throw new AudioCatalogError('Audio source has too many redirects.');
}

function parseWav(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44 ||
      buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new AudioCatalogError('Audio source is not a valid WAV file.');
  }

  let format = null;
  let dataOffset = -1;
  let dataLength = 0;
  for (let offset = 12; offset + 8 <= buffer.length;) {
    const chunkName = buffer.toString('ascii', offset, offset + 4);
    const chunkLength = buffer.readUInt32LE(offset + 4);
    const chunkData = offset + 8;
    if (chunkLength > buffer.length - chunkData) throw new AudioCatalogError('Audio source has a malformed WAV chunk.');
    if (chunkName === 'fmt ' && chunkLength >= 16) {
      format = {
        encoding: buffer.readUInt16LE(chunkData),
        channels: buffer.readUInt16LE(chunkData + 2),
        sampleRate: buffer.readUInt32LE(chunkData + 4),
        bitsPerSample: buffer.readUInt16LE(chunkData + 14)
      };
    } else if (chunkName === 'data' && dataOffset === -1) {
      dataOffset = chunkData;
      dataLength = chunkLength;
    }
    offset = chunkData + chunkLength + (chunkLength % 2);
  }

  if (!format || dataOffset < 0 ||
      ![1, 3].includes(format.encoding) ||
      ![8, 16, 24, 32].includes(format.bitsPerSample) ||
      (format.encoding === 3 && format.bitsPerSample !== 32) ||
      format.channels < 1 || format.channels > 8 ||
      format.sampleRate < 8_000 || format.sampleRate > 192_000) {
    throw new AudioCatalogError('Audio source uses an unsupported WAV format.');
  }
  const bytesPerSample = format.bitsPerSample / 8;
  const bytesPerFrame = bytesPerSample * format.channels;
  const frameCount = Math.floor(dataLength / bytesPerFrame);
  if (!frameCount) throw new AudioCatalogError('Audio source contains no samples.');
  return { ...format, bytesPerSample, bytesPerFrame, frameCount, dataOffset };
}

function readSample(buffer, wav, frame, channel) {
  const offset = wav.dataOffset + frame * wav.bytesPerFrame + channel * wav.bytesPerSample;
  if (wav.encoding === 3) return buffer.readFloatLE(offset);
  if (wav.bitsPerSample === 8) return (buffer.readUInt8(offset) - 128) / 128;
  if (wav.bitsPerSample === 16) return buffer.readInt16LE(offset) / 32_768;
  if (wav.bitsPerSample === 24) {
    let sample = buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
    if (sample & 0x800000) sample |= 0xff000000;
    return sample / 8_388_608;
  }
  return buffer.readInt32LE(offset) / 2_147_483_648;
}

function makeRandom(seed) {
  let value = seed >>> 0 || 1;
  return () => {
    value ^= value << 13;
    value ^= value >>> 17;
    value ^= value << 5;
    return (value >>> 0) / 0x1_0000_0000;
  };
}

function encodeWav(samples) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (!peak) throw new AudioCatalogError('The selected audio clip is silent.');
  const gain = Math.min(0.92 / peak, 1.5);
  const dataLength = samples.length * 2;
  const output = Buffer.allocUnsafe(44 + dataLength);
  output.write('RIFF', 0);
  output.writeUInt32LE(36 + dataLength, 4);
  output.write('WAVE', 8);
  output.write('fmt ', 12);
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(1, 20);
  output.writeUInt16LE(1, 22);
  output.writeUInt32LE(SAMPLE_RATE, 24);
  output.writeUInt32LE(SAMPLE_RATE * 2, 28);
  output.writeUInt16LE(2, 32);
  output.writeUInt16LE(16, 34);
  output.write('data', 36);
  output.writeUInt32LE(dataLength, 40);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] * gain));
    output.writeInt16LE(Math.round(value * 32_767), 44 + index * 2);
  }
  return output;
}

function remixWav(buffer, durationSeconds, segmentCount = 3, seed = 1) {
  const wav = parseWav(buffer);
  const random = makeRandom(seed);
  const outputLength = SAMPLE_RATE * durationSeconds;
  const output = new Float32Array(outputLength);
  const segments = Math.max(1, Math.min(segmentCount, Math.floor(durationSeconds)));
  const crossfade = Math.min(Math.floor(SAMPLE_RATE * 0.2), Math.floor(outputLength / (segments * 2)));
  const segmentLength = Math.ceil((outputLength + crossfade * (segments - 1)) / segments);
  const segmentStep = segmentLength - crossfade;

  for (let segment = 0; segment < segments; segment += 1) {
    const destinationStart = segment * segmentStep;
    const length = Math.min(segmentLength, outputLength - destinationStart);
    const sourceFramesNeeded = Math.ceil(length * wav.sampleRate / SAMPLE_RATE);
    const maxStart = Math.max(0, wav.frameCount - sourceFramesNeeded);
    const sourceStart = Math.floor(random() * (maxStart + 1));

    for (let index = 0; index < length; index += 1) {
      const sourcePosition = sourceStart + index * wav.sampleRate / SAMPLE_RATE;
      const sourceFrame = Math.floor(sourcePosition) % wav.frameCount;
      const nextFrame = (sourceFrame + 1) % wav.frameCount;
      const fraction = sourcePosition - Math.floor(sourcePosition);
      let sample = 0;
      for (let channel = 0; channel < wav.channels; channel += 1) {
        const first = readSample(buffer, wav, sourceFrame, channel);
        const second = readSample(buffer, wav, nextFrame, channel);
        sample += first + (second - first) * fraction;
      }
      sample /= wav.channels;

      let fade = 1;
      if (segment > 0 && index < crossfade) fade = index / crossfade;
      if (segment < segments - 1 && index >= length - crossfade) {
        fade = Math.min(fade, (length - index - 1) / crossfade);
      }
      output[destinationStart + index] += sample * Math.max(0, fade);
    }
  }
  const edgeFade = Math.min(Math.floor(SAMPLE_RATE * 0.15), Math.floor(outputLength / 4));
  for (let index = 0; index < edgeFade; index += 1) {
    const fade = index / edgeFade;
    output[index] *= fade;
    output[outputLength - index - 1] *= fade;
  }
  return encodeWav(output);
}

async function requestJson(url, options, fetchFn, requestName) {
  const response = await fetchFn(url, { ...options, signal: AbortSignal.timeout(15_000) });
  if (response.status === 429) {
    throw new AudioCatalogError(`${requestName} was rate-limited.`, 'The free audio catalog is busy. Please try again shortly.');
  }
  if (!response.ok) {
    throw new AudioCatalogError(`${requestName} failed with status ${response.status}.`, 'The free audio catalog is temporarily unavailable.');
  }
  return response.json();
}

async function createCatalogAudio(prompt, category, durationSeconds, seed = Date.now(), fetchFn = globalThis.fetch) {
  validatePromptAndDuration(prompt, durationSeconds, category);
  const searchUrl = new URL(COMMONS_API);
  searchUrl.searchParams.set('action', 'query');
  searchUrl.searchParams.set('generator', 'search');
  searchUrl.searchParams.set('gsrnamespace', '6');
  searchUrl.searchParams.set('gsrlimit', `${MAX_SEARCH_RESULTS}`);
  searchUrl.searchParams.set('gsrsearch', `${prompt} filemime:audio/wav`);
  searchUrl.searchParams.set('prop', 'imageinfo');
  searchUrl.searchParams.set('iiprop', 'url|mime|size|extmetadata');
  searchUrl.searchParams.set('format', 'json');
  searchUrl.searchParams.set('formatversion', '2');

  const searchData = await requestJson(searchUrl, {
    headers: { 'User-Agent': USER_AGENT }
  }, fetchFn, 'Wikimedia Commons audio search');
  const pages = searchData.query?.pages || [];
  const candidates = selectLicensedWavs(pages.map(normalizeCommonsPage));
  if (!candidates.length) {
    throw new AudioCatalogError(
      `No CC0 or public-domain WAV clips found for "${prompt}".`,
      'No CC0/public-domain WAV clips matched. Try a broader prompt.'
    );
  }

  let lastError;
  for (const asset of candidates.slice(0, 5)) {
    try {
      const source = await downloadWav(asset, fetchFn);
      const audio = remixWav(source, durationSeconds, category === 'music' ? 3 : 2, seed);
      return { audio, source: asset };
    } catch (error) {
      lastError = error;
    }
  }
  throw new AudioCatalogError(
    'Wikimedia Commons results could not be downloaded or remixed as WAV audio.',
    'Matching clips were found, but none could be downloaded and remixed. Please try another prompt.',
    { cause: lastError }
  );
}

module.exports = {
  AudioCatalogError,
  createCatalogAudio,
  isLicensedWav,
  remixWav,
  selectLicensedWavs
};
