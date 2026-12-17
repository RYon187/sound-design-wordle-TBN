import { StrictMode, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { WigglyText } from '../wiggly_text';
import { AudioPlayer } from '../audio/audio_player';
import { runAudioPipeline, type AudioPipelineResult } from '../audio/audio_handler';
import { authClient } from '../auth';
import { useAuth } from '../auth_context';

import '../style.css'

interface MedalDefinition {
  medal_id: number;
  name: string;
  description: string | null;
  color: string;
  minimum_score: number | null;
  maximum_score: number | null;
}

const API_URL = import.meta.env.VITE_API_URL;
const MEDAL_COLOR_PATTERN = /^#[\da-f]{6}$/i;

interface SavedSubmission {
  scoreId: number;
  score: number;
  medalIds: number[];
}

interface ScheduledAudio {
  url: string;
  fileName: string;
}

type DailyScoreLookup =
  | { authUserId: string; status: 'none' }
  | {
      authUserId: string;
      status: 'found';
      score: number;
      medalIds: number[];
      breakdown: AudioPipelineResult | null;
    }
  | { authUserId: string; status: 'error'; error: string };

function parseMedalCatalog(payload: unknown): MedalDefinition[] {
  if (!Array.isArray(payload)) {
    throw new Error('The medal catalog response was invalid.');
  }

  return payload.map((entry) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new Error('The medal catalog contains an invalid entry.');
    }

    const medal = entry as Record<string, unknown>;
    const minimumScore = medal.minimum_score;
    const maximumScore = medal.maximum_score;
    const validMinimum = minimumScore === null ||
      (typeof minimumScore === 'number' && Number.isInteger(minimumScore));
    const validMaximum = maximumScore === null ||
      (typeof maximumScore === 'number' && Number.isInteger(maximumScore));

    if (
      typeof medal.medal_id !== 'number' ||
      !Number.isInteger(medal.medal_id) ||
      typeof medal.name !== 'string' ||
      !(medal.description === null || typeof medal.description === 'string') ||
      typeof medal.color !== 'string' ||
      !MEDAL_COLOR_PATTERN.test(medal.color) ||
      !validMinimum ||
      !validMaximum ||
      (minimumScore === null) !== (maximumScore === null) ||
      (typeof minimumScore === 'number' &&
        typeof maximumScore === 'number' &&
        (minimumScore < 0 || maximumScore > 1000 || minimumScore > maximumScore))
    ) {
      throw new Error('The medal catalog contains invalid medal data.');
    }

    return {
      medal_id: medal.medal_id,
      name: medal.name,
      description: medal.description,
      color: medal.color,
      minimum_score: minimumScore,
      maximum_score: maximumScore,
    };
  });
}

function parseSavedSubmission(payload: unknown): SavedSubmission {
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('The saved score response was invalid.');
  }

  const submission = payload as Record<string, unknown>;
  if (
    typeof submission.score_id !== 'number' ||
    !Number.isInteger(submission.score_id) ||
    typeof submission.score !== 'number' ||
    !Number.isInteger(submission.score) ||
    submission.score < 0 ||
    submission.score > 1000 ||
    !Array.isArray(submission.medals)
  ) {
    throw new Error('The saved score response was invalid.');
  }

  const medalIds = submission.medals.map((entry) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new Error('The saved score returned invalid medal data.');
    }

    const medal = entry as Record<string, unknown>;
    if (typeof medal.medal_id !== 'number' || !Number.isInteger(medal.medal_id)) {
      throw new Error('The saved score returned invalid medal data.');
    }

    return medal.medal_id;
  });

  return {
    scoreId: submission.score_id,
    score: submission.score,
    medalIds,
  };
}

function getResponseError(payload: unknown, fallback: string): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof payload.error === 'string'
  ) {
    return payload.error;
  }

  return fallback;
}

async function getAuthenticatedToken(): Promise<string> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return token;
}

interface CardProps {
  content: string
}

export function Card({ content }: CardProps) {
  return (
    <div className = "card">
      <WigglyText text = { content } offset = { 0 }/>
    </div>
  );
}

interface SubmissionScorePanelProps {
  score: number;
  breakdown: AudioPipelineResult | null;
  medalIds: number[];
  isGuest?: boolean;
  medals: MedalDefinition[] | null;
  isLoadingMedals: boolean;
  medalLoadError: string | null;
}

function SubmissionScorePanel({
  score,
  breakdown,
  medalIds,
  isGuest = false,
  medals,
  isLoadingMedals,
  medalLoadError,
}: SubmissionScorePanelProps) {
  const earnedMedals = medals?.filter((medal) => {
    if (medalIds.length > 0) {
      return medalIds.includes(medal.medal_id);
    }

    return medal.minimum_score !== null &&
      medal.maximum_score !== null &&
      score >= medal.minimum_score &&
      score <= medal.maximum_score;
  }) ?? [];

  return (
    <section className="submission-score-panel" aria-live="polite">
      <span>Similarity scores (0&ndash;1)</span>
      {breakdown ? (
        <div className="submission-score-metrics">
          <div className="submission-score-metric">
            <span>Duration</span>
            <strong>{breakdown.duration.toFixed(3)}</strong>
          </div>
          <div className="submission-score-metric">
            <span>Pitch / frequency</span>
            <strong>{breakdown.pitch.toFixed(3)}</strong>
          </div>
          <div className="submission-score-metric">
            <span>Waveform</span>
            <strong>{breakdown.waveform.toFixed(3)}</strong>
          </div>
        </div>
      ) : (
        <p className="submission-breakdown-unavailable">
          Similarity breakdown is not stored for saved scores.
        </p>
      )}
      <div className="submission-cumulative-score">
        <span>Final score</span>
        <strong>{score.toFixed(0)}</strong>
      </div>
      {isGuest && (
        <p className="guest-score-note">Guest score — not saved.</p>
      )}
      <div className="earned-medals-panel" aria-label="Medals earned">
        {isLoadingMedals ? (
          <p>Loading medals...</p>
        ) : medalLoadError ? (
          <p role="alert">{medalLoadError}</p>
        ) : earnedMedals.length !== 1 ? (
          <p role="alert">Could not determine a unique medal for this score.</p>
        ) : (
          earnedMedals.map((medal) => (
            <span
              className="earned-medal-badge"
              key={medal.medal_id}
              style={{ backgroundColor: medal.color }}
              tabIndex={0}
              aria-describedby={`medal-tooltip-${medal.medal_id}`}
            >
              {medal.name}
              <span
                className="earned-medal-tooltip"
                id={`medal-tooltip-${medal.medal_id}`}
                role="tooltip"
              >
                {medal.description || 'No description available.'}
              </span>
            </span>
          ))
        )}
      </div>
    </section>
  );
}

function Game() {
  const { authUser, user, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dailyScoreLookup, setDailyScoreLookup] = useState<DailyScoreLookup | null>(null);
  const [scoreLookupRetry, setScoreLookupRetry] = useState(0);
  const [guestResult, setGuestResult] = useState<AudioPipelineResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [medals, setMedals] = useState<MedalDefinition[] | null>(null);
  const [isLoadingMedals, setIsLoadingMedals] = useState(true);
  const [medalLoadError, setMedalLoadError] = useState<string | null>(null);
  const [scheduledAudio, setScheduledAudio] = useState<ScheduledAudio | null>(null);
  const [isLoadingScheduledAudio, setIsLoadingScheduledAudio] = useState(true);
  const [scheduledAudioError, setScheduledAudioError] = useState<string | null>(null);
  const currentAuthUserId = authUser?.id ?? null;
  const currentGameUserId = user?.id ?? null;

  useEffect(() => {
    const controller = new AbortController();
    let audioUrl: string | null = null;

    async function loadScheduledAudio() {
      try {
        const response = await fetch(`${API_URL}/scheduled-audio`, {
          signal: controller.signal,
        });
        if (response.status === 404) {
          throw new Error('No scheduled audio is available yet.');
        }
        if (!response.ok) {
          throw new Error(`Failed to load scheduled audio (${response.status})`);
        }

        const contentType = (response.headers.get('content-type') ?? '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const fileExtension = contentType === 'audio/mpeg'
          ? 'mp3'
          : contentType === 'audio/wav'
            ? 'wav'
            : null;
        if (!fileExtension) {
          throw new Error('The scheduled audio has an unsupported format.');
        }

        const audioBlob = await response.blob();
        audioUrl = URL.createObjectURL(audioBlob);
        if (controller.signal.aborted) {
          URL.revokeObjectURL(audioUrl);
          audioUrl = null;
          return;
        }

        setScheduledAudio({
          url: audioUrl,
          fileName: `scheduled-audio.${fileExtension}`,
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          setScheduledAudioError(
            error instanceof Error ? error.message : 'Failed to load scheduled audio.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingScheduledAudio(false);
        }
      }
    }

    void loadScheduledAudio();
    return () => {
      controller.abort();
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (authLoading || currentAuthUserId === null || currentGameUserId === null) return;

    const controller = new AbortController();
    const authUserId = currentAuthUserId;

    async function loadTodaysScore() {
      try {
        const token = await getAuthenticatedToken();
        const response = await fetch(`${API_URL}/scores/today/me`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (response.status === 404) {
          setDailyScoreLookup({ authUserId, status: 'none' });
          return;
        }

        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(getResponseError(payload, "Failed to check today's score."));
        }

        const submission = parseSavedSubmission(payload);
        setDailyScoreLookup({
          authUserId,
          status: 'found',
          score: submission.score,
          medalIds: submission.medalIds,
          breakdown: null,
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          setDailyScoreLookup({
            authUserId,
            status: 'error',
            error: error instanceof Error ? error.message : "Failed to check today's score.",
          });
        }
      }
    }

    void loadTodaysScore();
    return () => controller.abort();
  }, [authLoading, currentAuthUserId, currentGameUserId, scoreLookupRetry]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadMedals() {
      try {
        const response = await fetch(`${API_URL}/medals`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Failed to load medals (${response.status})`);
        }

        const catalog = parseMedalCatalog(await response.json());
        setMedals(catalog);
      } catch (error) {
        if (!controller.signal.aborted) {
          setMedalLoadError(
            error instanceof Error ? error.message : 'Failed to load medals.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingMedals(false);
        }
      }
    }

    void loadMedals();
    return () => controller.abort();
  }, []);

  const handleFileSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const authUserId = authUser?.id ?? null;
    const canSaveScore = authUser !== null && user !== null;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension !== 'wav' && extension !== 'mp3') {
      setUploadError('Choose a .wav or .mp3 file.');
      input.value = '';
      return;
    }
    if (!scheduledAudio) {
      setUploadError('Scheduled audio is not available.');
      input.value = '';
      return;
    }

    setUploadError(null);
    setIsAnalyzing(true);

    try {
      const analysis = await runAudioPipeline(scheduledAudio.url, file);
      if (!canSaveScore || authUserId === null) {
        setGuestResult(analysis);
        return;
      }

      const token = await getAuthenticatedToken();
      const response = await fetch(`${API_URL}/scores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ score: analysis.cumulativeScore }),
      });

      if (response.status === 409) {
        setDailyScoreLookup(null);
        setScoreLookupRetry((retry) => retry + 1);
        return;
      }

      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(getResponseError(payload, 'Failed to save your score.'));
      }

      const submission = parseSavedSubmission(payload);
      setDailyScoreLookup({
        authUserId,
        status: 'found',
        score: submission.score,
        medalIds: submission.medalIds,
        breakdown: { ...analysis, cumulativeScore: submission.score },
      });
    } catch (error) {
      setUploadError(
        error instanceof Error ? error.message : 'Failed to analyze and save the score.'
      );
    } finally {
      setIsAnalyzing(false);
      input.value = '';
    }
  };

  const canSaveScore = authUser !== null && user !== null;
  const currentScoreLookup = canSaveScore && authUser &&
    dailyScoreLookup?.authUserId === authUser.id
    ? dailyScoreLookup
    : null;

  return (
    <StrictMode>
      <main className = "game-page">
        <Card content = "SOUND DESIGNDLE" />
        {scheduledAudio ? (
          <>
            <AudioPlayer src={scheduledAudio.url} />
            <a
              className="download-sound-button"
              href={scheduledAudio.url}
              download={scheduledAudio.fileName}
            >
              DOWNLOAD SOUND
            </a>
          </>
        ) : (
          <p role={scheduledAudioError ? 'alert' : 'status'}>
            {isLoadingScheduledAudio
              ? 'Loading scheduled audio...'
              : scheduledAudioError ?? 'Scheduled audio is unavailable.'}
          </p>
        )}
        {authLoading ? (
          <p>Checking your account...</p>
        ) : canSaveScore && !currentScoreLookup ? (
          <p>Checking whether you have played today...</p>
        ) : canSaveScore && currentScoreLookup?.status === 'error' ? (
          <div className="game-score-error">
            <p role="alert">{currentScoreLookup.error}</p>
            <button
              type="button"
              onClick={() => {
                setDailyScoreLookup(null);
                setScoreLookupRetry((retry) => retry + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : canSaveScore && currentScoreLookup?.status === 'found' ? (
          <SubmissionScorePanel
            score={currentScoreLookup.score}
            breakdown={currentScoreLookup.breakdown}
            medalIds={currentScoreLookup.medalIds}
            medals={medals}
            isLoadingMedals={isLoadingMedals}
            medalLoadError={medalLoadError}
          />
        ) : !canSaveScore && guestResult ? (
          <SubmissionScorePanel
            score={Math.round(guestResult.cumulativeScore)}
            breakdown={guestResult}
            medalIds={[]}
            isGuest
            medals={medals}
            isLoadingMedals={isLoadingMedals}
            medalLoadError={medalLoadError}
          />
        ) : isLoadingScheduledAudio ? (
          <p>Loading scheduled audio...</p>
        ) : !scheduledAudio ? (
          <p className="upload-submission-error" role="alert">
            {scheduledAudioError ?? 'Scheduled audio is unavailable.'}
          </p>
        ) : (
          <>
            <input
              ref={fileInputRef}
              className="submission-file-input"
              type="file"
              accept=".wav,.mp3,audio/wav,audio/x-wav,audio/mpeg"
              onChange={handleFileSelection}
            />
            <button
              className="upload-submission-button"
              type="button"
              disabled={isAnalyzing}
              onClick={() => fileInputRef.current?.click()}
            >
              {isAnalyzing
                ? canSaveScore
                  ? 'ANALYZING & SAVING...'
                  : 'ANALYZING...'
                : 'UPLOAD SUBMISSION'}
            </button>
            {uploadError && <p className="upload-submission-error" role="alert">{uploadError}</p>}
          </>
        )}
      </main>
    </StrictMode>
  );
}

export default Game;