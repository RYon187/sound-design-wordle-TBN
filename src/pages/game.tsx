import { StrictMode, useRef, useState, type ChangeEvent } from 'react';
import { WigglyText } from '../wiggly_text';
import { AudioPlayer } from '../audio/audio_player';
import testAudioUrl from '../audio/test_audio.wav';

import '../style.css'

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

function SubmissionScorePanel({ score }: { score: number }) {
  return (
    <section className="submission-score-panel" aria-live="polite">
      <span>Your submission score</span>
      <strong>{score}</strong>
    </section>
  );
}

function Game() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [score, setScore] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension !== 'wav' && extension !== 'mp3') {
      setUploadError('Choose a .wav or .mp3 file.');
      event.currentTarget.value = '';
      return;
    }

    setUploadError(null);
    setScore(Math.floor(Math.random() * 500));
  };

  return (
    <StrictMode>
      <main className = "game-page">
        <Card content = "SOUND DESIGNDLE" />
        <AudioPlayer src={testAudioUrl} />
        <a
          className="download-sound-button"
          href={testAudioUrl}
          download="test_audio.wav"
        >
          DOWNLOAD SOUND
        </a>
        {score === null ? (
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
              onClick={() => fileInputRef.current?.click()}
            >
              UPLOAD SUBMISSION
            </button>
            {uploadError && <p className="upload-submission-error" role="alert">{uploadError}</p>}
          </>
        ) : (
          <SubmissionScorePanel score={score} />
        )}
      </main>
    </StrictMode>
  );
}

export default Game;