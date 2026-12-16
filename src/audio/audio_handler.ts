import decodeAudio from './audio_decoder';
import {
  calculateDurationSimilarity,
  calculatePitchSimilarity,
  calculateWaveformSimilarity,
  estimatePitch,
  prepareAudio,
  type AudioProcessingOptions,
  type AudioSimilarityScores,
} from './similarity';

export type { AudioSimilarityScores } from './similarity';

const CUMULATIVE_SCORE_SCALE = 1000;
const CUMULATIVE_SCORE_WEIGHTS = {
  duration: 0.2,
  pitch: 0.3,
  waveform: 0.5,
};

export const AUDIO_PIPELINE_OPTIONS: AudioProcessingOptions = {
  silenceRmsThreshold: 0.015,
  silenceWindowMilliseconds: 20,
  pitchFrameSize: 4096,
  pitchFrameCount: 8,
  minimumPitchHz: 60,
  maximumPitchHz: 1000,
  minimumPitchAutocorrelation: 0.25,
  waveformSampleCount: 512,
  waveformMaximumShiftRatio: 0.03,
};

export interface AudioPipelineResult extends AudioSimilarityScores {
  cumulativeScore: number;
}

export async function runAudioPipeline(
  referenceAudioUrl: string,
  submittedAudio: Blob
): Promise<AudioPipelineResult> {
  const referenceResponse = await fetch(referenceAudioUrl);
  if (!referenceResponse.ok) {
    throw new Error(`Failed to load reference audio (${referenceResponse.status})`);
  }

  const [referenceBlob, submittedBuffer] = await Promise.all([
    referenceResponse.blob(),
    decodeAudio(submittedAudio),
  ]);
  const referenceBuffer = await decodeAudio(referenceBlob);
  const reference = prepareAudio(referenceBuffer, AUDIO_PIPELINE_OPTIONS);
  const submission = prepareAudio(submittedBuffer, AUDIO_PIPELINE_OPTIONS);

  const referencePitch = estimatePitch(reference, AUDIO_PIPELINE_OPTIONS);
  const submittedPitch = estimatePitch(submission, AUDIO_PIPELINE_OPTIONS);

  const scores = {
    duration: calculateDurationSimilarity(reference, submission),
    pitch: calculatePitchSimilarity(
      referencePitch,
      submittedPitch,
      AUDIO_PIPELINE_OPTIONS.minimumPitchHz,
      AUDIO_PIPELINE_OPTIONS.maximumPitchHz
    ),
    waveform: calculateWaveformSimilarity(
      reference.samples,
      submission.samples,
      AUDIO_PIPELINE_OPTIONS.waveformSampleCount,
      AUDIO_PIPELINE_OPTIONS.waveformMaximumShiftRatio
    ),
  };

  return {
    ...scores,
    cumulativeScore: calculateCumulativeScore(scores),
  };
}

export function calculateCumulativeScore(scores: AudioSimilarityScores): number {
  return CUMULATIVE_SCORE_SCALE * (
    CUMULATIVE_SCORE_WEIGHTS.duration * scores.duration +
    CUMULATIVE_SCORE_WEIGHTS.pitch * scores.pitch +
    CUMULATIVE_SCORE_WEIGHTS.waveform * scores.waveform
  );
}
