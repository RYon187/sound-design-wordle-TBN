export interface AudioProcessingOptions {
  silenceRmsThreshold: number;
  silenceWindowMilliseconds: number;
  pitchFrameSize: number;
  pitchFrameCount: number;
  minimumPitchHz: number;
  maximumPitchHz: number;
  minimumPitchAutocorrelation: number;
  waveformSampleCount: number;
  waveformMaximumShiftRatio: number;
}

export interface PreparedAudio {
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

export interface AudioSimilarityScores {
  duration: number;
  pitch: number;
  waveform: number;
}

export function prepareAudio(
  audioBuffer: AudioBuffer,
  options: AudioProcessingOptions
): PreparedAudio {
  const monoSamples = new Float32Array(audioBuffer.length);

  for (let channelIndex = 0; channelIndex < audioBuffer.numberOfChannels; channelIndex += 1) {
    const channel = audioBuffer.getChannelData(channelIndex);
    for (let sampleIndex = 0; sampleIndex < channel.length; sampleIndex += 1) {
      monoSamples[sampleIndex] += channel[sampleIndex] / audioBuffer.numberOfChannels;
    }
  }

  let peak = 0;
  for (const sample of monoSamples) {
    peak = Math.max(peak, Math.abs(sample));
  }

  if (!Number.isFinite(peak) || peak === 0) {
    throw new Error('The audio contains no audible signal.');
  }

  for (let sampleIndex = 0; sampleIndex < monoSamples.length; sampleIndex += 1) {
    monoSamples[sampleIndex] /= peak;
  }

  const windowSize = Math.max(
    1,
    Math.round((audioBuffer.sampleRate * options.silenceWindowMilliseconds) / 1000)
  );
  let firstAudibleSample = -1;
  let lastAudibleSample = -1;

  for (let start = 0; start < monoSamples.length; start += windowSize) {
    const end = Math.min(start + windowSize, monoSamples.length);
    let energy = 0;

    for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
      energy += monoSamples[sampleIndex] * monoSamples[sampleIndex];
    }

    const rms = Math.sqrt(energy / (end - start));
    if (rms >= options.silenceRmsThreshold) {
      if (firstAudibleSample === -1) {
        firstAudibleSample = start;
      }
      lastAudibleSample = end;
    }
  }

  if (firstAudibleSample === -1 || lastAudibleSample <= firstAudibleSample) {
    throw new Error('The audio contains only silence.');
  }

  const samples = monoSamples.slice(firstAudibleSample, lastAudibleSample);
  return {
    samples,
    sampleRate: audioBuffer.sampleRate,
    duration: samples.length / audioBuffer.sampleRate,
  };
}

export function calculateDurationSimilarity(
  reference: PreparedAudio,
  submission: PreparedAudio
): number {
  const longestDuration = Math.max(reference.duration, submission.duration);
  if (longestDuration === 0) return 0;

  return clamp(Math.min(reference.duration, submission.duration) / longestDuration);
}

export function estimatePitch(
  audio: PreparedAudio,
  options: AudioProcessingOptions
): number | null {
  const frameSize = Math.min(options.pitchFrameSize, audio.samples.length);
  if (frameSize < 3) return null;

  const minimumLag = Math.max(1, Math.floor(audio.sampleRate / options.maximumPitchHz));
  const maximumLag = Math.min(
    Math.floor(audio.sampleRate / options.minimumPitchHz),
    frameSize - 2
  );
  if (minimumLag > maximumLag) return null;

  const availableFrameCount = Math.max(1, Math.floor(audio.samples.length / frameSize));
  const frameCount = Math.min(options.pitchFrameCount, availableFrameCount);
  const lastFrameStart = Math.max(0, audio.samples.length - frameSize);
  const estimates: number[] = [];

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const frameStart = frameCount === 1
      ? Math.floor(lastFrameStart / 2)
      : Math.round((frameIndex * lastFrameStart) / (frameCount - 1));
    let mean = 0;

    for (let sampleIndex = 0; sampleIndex < frameSize; sampleIndex += 1) {
      mean += audio.samples[frameStart + sampleIndex];
    }
    mean /= frameSize;

    let energy = 0;
    for (let sampleIndex = 0; sampleIndex < frameSize; sampleIndex += 1) {
      const centeredSample = audio.samples[frameStart + sampleIndex] - mean;
      energy += centeredSample * centeredSample;
    }
    const rms = Math.sqrt(energy / frameSize);
    if (rms < options.silenceRmsThreshold) continue;

    let bestLag = 0;
    let bestCorrelation = -1;

    for (let lag = minimumLag; lag <= maximumLag; lag += 1) {
      let correlation = 0;
      let leftEnergy = 0;
      let rightEnergy = 0;

      for (let sampleIndex = 0; sampleIndex < frameSize - lag; sampleIndex += 1) {
        const left = audio.samples[frameStart + sampleIndex] - mean;
        const right = audio.samples[frameStart + sampleIndex + lag] - mean;
        correlation += left * right;
        leftEnergy += left * left;
        rightEnergy += right * right;
      }

      const normalizedCorrelation = leftEnergy === 0 || rightEnergy === 0
        ? 0
        : correlation / Math.sqrt(leftEnergy * rightEnergy);

      if (normalizedCorrelation > bestCorrelation) {
        bestCorrelation = normalizedCorrelation;
        bestLag = lag;
      }
    }

    if (bestLag > 0 && bestCorrelation >= options.minimumPitchAutocorrelation) {
      estimates.push(audio.sampleRate / bestLag);
    }
  }

  if (estimates.length === 0) return null;
  estimates.sort((left, right) => left - right);
  const middle = Math.floor(estimates.length / 2);

  return estimates.length % 2 === 0
    ? (estimates[middle - 1] + estimates[middle]) / 2
    : estimates[middle];
}

export function calculatePitchSimilarity(
  referencePitch: number | null,
  submissionPitch: number | null,
  minimumPitchHz: number,
  maximumPitchHz: number
): number {
  if (referencePitch === null || submissionPitch === null) return 0;

  const maximumOctaveDistance = Math.log2(maximumPitchHz / minimumPitchHz);
  const octaveDistance = Math.abs(Math.log2(referencePitch / submissionPitch));
  return clamp(1 - octaveDistance / maximumOctaveDistance);
}

export function calculateWaveformSimilarity(
  referenceSamples: Float32Array,
  submissionSamples: Float32Array,
  sampleCount: number,
  maximumShiftRatio: number
): number {
  const reference = resample(referenceSamples, sampleCount);
  const submission = resample(submissionSamples, sampleCount);
  const maximumShift = Math.floor(sampleCount * maximumShiftRatio);
  let bestCorrelation = -1;

  for (let shift = -maximumShift; shift <= maximumShift; shift += 1) {
    const referenceStart = Math.max(0, shift);
    const submissionStart = Math.max(0, -shift);
    const overlapLength = sampleCount - Math.abs(shift);
    let product = 0;
    let referenceEnergy = 0;
    let submissionEnergy = 0;

    for (let index = 0; index < overlapLength; index += 1) {
      const referenceSample = reference[referenceStart + index];
      const submissionSample = submission[submissionStart + index];
      product += referenceSample * submissionSample;
      referenceEnergy += referenceSample * referenceSample;
      submissionEnergy += submissionSample * submissionSample;
    }

    const correlation = referenceEnergy === 0 || submissionEnergy === 0
      ? 0
      : product / Math.sqrt(referenceEnergy * submissionEnergy);
    bestCorrelation = Math.max(bestCorrelation, correlation);
  }

  return clamp((bestCorrelation + 1) / 2);
}

function resample(samples: Float32Array, sampleCount: number): Float32Array {
  const result = new Float32Array(sampleCount);
  if (samples.length === 1) {
    result.fill(samples[0]);
    return result;
  }

  for (let index = 0; index < sampleCount; index += 1) {
    const position = (index * (samples.length - 1)) / (sampleCount - 1);
    const leftIndex = Math.floor(position);
    const rightIndex = Math.min(leftIndex + 1, samples.length - 1);
    const fraction = position - leftIndex;
    result[index] =
      samples[leftIndex] * (1 - fraction) + samples[rightIndex] * fraction;
  }

  return result;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}