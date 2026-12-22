const SAMPLE_RATE = 22_050;

function validateRequest(prompt, durationSeconds, minimumDuration, maximumDuration) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 500) {
    throw new TypeError('Prompt must contain between 1 and 500 characters.');
  }
  if (!Number.isInteger(durationSeconds) || durationSeconds < minimumDuration || durationSeconds > maximumDuration) {
    throw new RangeError(`Duration must be between ${minimumDuration} and ${maximumDuration} seconds.`);
  }
}

function hashPrompt(prompt) {
  let hash = 0x811c9dc5;
  for (const character of prompt.toLowerCase()) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0 || 1;
}

function createRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x1_0000_0000;
  };
}

function addTone(samples, startSeconds, durationSeconds, startFrequency, endFrequency, amplitude, random, envelope = 'note') {
  const start = Math.max(0, Math.floor(startSeconds * SAMPLE_RATE));
  const end = Math.min(samples.length, Math.floor((startSeconds + durationSeconds) * SAMPLE_RATE));
  const duration = (end - start) / SAMPLE_RATE;
  if (duration <= 0) return;

  const release = Math.min(0.08, duration * 0.35);
  const attack = Math.min(0.02, duration * 0.2);
  const phaseOffset = random() * Math.PI * 2;
  for (let index = start; index < end; index += 1) {
    const time = (index - start) / SAMPLE_RATE;
    const progress = time / duration;
    const frequencyDelta = endFrequency - startFrequency;
    const phase = 2 * Math.PI * (startFrequency * time + frequencyDelta * time * progress / 2) + phaseOffset;
    const wave = Math.sin(phase) + 0.22 * Math.sin(phase * 2) + 0.08 * Math.sin(phase * 3);
    const fadeIn = attack ? Math.min(1, time / attack) : 1;
    const fadeOut = release ? Math.min(1, (duration - time) / release) : 1;
    const decay = envelope === 'decay' ? Math.exp(-5 * progress) : 1;
    samples[index] += wave * amplitude * fadeIn * fadeOut * decay;
  }
}

function addNoise(samples, startSeconds, durationSeconds, amplitude, random, filterAmount = 0.16) {
  const start = Math.max(0, Math.floor(startSeconds * SAMPLE_RATE));
  const end = Math.min(samples.length, Math.floor((startSeconds + durationSeconds) * SAMPLE_RATE));
  const duration = (end - start) / SAMPLE_RATE;
  let filtered = 0;
  for (let index = start; index < end; index += 1) {
    const time = (index - start) / SAMPLE_RATE;
    const progress = duration ? time / duration : 1;
    filtered += filterAmount * ((random() * 2 - 1) - filtered);
    samples[index] += filtered * amplitude * Math.exp(-3 * progress);
  }
}

function createWav(samples) {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const gain = peak > 0 ? Math.min(0.92 / peak, 4) : 1;
  const pcmBytes = samples.length * 2;
  const wav = Buffer.allocUnsafe(44 + pcmBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + pcmBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcmBytes, 40);

  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] * gain));
    wav.writeInt16LE(Math.round(value * 32_767), 44 + index * 2);
  }
  return wav;
}

function generateSong(prompt, durationSeconds, seed = hashPrompt(prompt)) {
  validateRequest(prompt, durationSeconds, 10, 30);
  const random = createRandom(seed);
  const samples = new Float32Array(SAMPLE_RATE * durationSeconds);
  const isMinor = /\b(minor|sad|dark|moody|melancholy|spooky)\b/i.test(prompt);
  const scale = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const progressions = isMinor
    ? [[0, 5, 2, 6], [0, 3, 6, 4], [0, 6, 3, 4]]
    : [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 0]];
  const progression = progressions[Math.floor(random() * progressions.length)];
  const tempo = 88 + Math.floor(random() * 39);
  const beatSeconds = 60 / tempo;
  const beatCount = Math.ceil(durationSeconds / beatSeconds);

  for (let beat = 0; beat < beatCount; beat += 1) {
    const start = beat * beatSeconds;
    const bar = Math.floor(beat / 4);
    const chordDegree = progression[bar % progression.length];
    const root = scale[chordDegree];

    addTone(samples, start, beatSeconds * 0.72, 65.41 * 2 ** (root / 12), 65.41 * 2 ** (root / 12), 0.1, random, 'decay');
    addTone(samples, start, 0.045, 105 - random() * 20, 42, 0.12, random, 'decay');
    if (beat % 4 === 1 || beat % 4 === 3) {
      addNoise(samples, start, 0.11, 0.045, random, 0.7);
    }
    if (beat % 4 === 0) {
      for (const [chordIndex, scaleOffset] of [0, 2, 4].entries()) {
        const note = scale[(chordDegree + scaleOffset) % scale.length];
        const octave = chordIndex === 0 ? 3 : 4;
        const frequency = 130.81 * 2 ** ((note + 12 * (octave - 3)) / 12);
        addTone(samples, start, beatSeconds * 3.5, frequency, frequency, 0.055, random);
      }
    }
  }

  const stepSeconds = beatSeconds / 2;
  const melodySteps = Math.ceil(durationSeconds / stepSeconds);
  for (let step = 0; step < melodySteps; step += 1) {
    if (random() < 0.16) continue;
    const start = step * stepSeconds;
    const degree = Math.floor(random() * scale.length);
    const octave = random() < 0.18 ? 6 : 5;
    const frequency = 261.63 * 2 ** ((scale[degree] + 12 * (octave - 4)) / 12);
    addTone(samples, start, stepSeconds * (0.55 + random() * 0.3), frequency, frequency, 0.09, random);
  }

  return createWav(samples);
}

function generateSound(prompt, durationSeconds, seed = hashPrompt(prompt)) {
  validateRequest(prompt, durationSeconds, 1, 8);
  const random = createRandom(seed);
  const samples = new Float32Array(SAMPLE_RATE * durationSeconds);
  const normalizedPrompt = prompt.toLowerCase();

  if (/\b(bell|chime|magic|spark|notification)\b/.test(normalizedPrompt)) {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((frequency, index) => {
      addTone(samples, index * 0.12, durationSeconds * 0.8, frequency * (0.92 + random() * 0.16), frequency, 0.2, random, 'decay');
    });
  } else if (/\b(laser|sci.?fi|zap|robot)\b/.test(normalizedPrompt)) {
    const startFrequency = 180 + random() * 500;
    addTone(samples, 0, durationSeconds * 0.75, startFrequency, 45 + random() * 60, 0.35, random, 'decay');
    addTone(samples, durationSeconds * 0.18, durationSeconds * 0.55, 90, startFrequency * 0.7, 0.16, random, 'decay');
  } else if (/\b(boom|impact|explosion|thunder|hit)\b/.test(normalizedPrompt)) {
    addTone(samples, 0, durationSeconds, 110 + random() * 30, 32, 0.5, random, 'decay');
    addNoise(samples, 0, durationSeconds * 0.7, 0.38, random, 0.5);
  } else if (/\b(rain|wind|ocean|water|fire|nature)\b/.test(normalizedPrompt)) {
    addNoise(samples, 0, durationSeconds, 0.32, random, 0.035);
    addTone(samples, 0, durationSeconds, 95 + random() * 40, 70 + random() * 30, 0.08, random);
  } else {
    addNoise(samples, 0, durationSeconds, 0.35, random, 0.12);
    addTone(samples, 0, durationSeconds, 420 + random() * 300, 70 + random() * 70, 0.2, random, 'decay');
    addNoise(samples, durationSeconds * 0.2, durationSeconds * 0.55, 0.12, random, 0.55);
  }

  return createWav(samples);
}

module.exports = { generateSong, generateSound };
