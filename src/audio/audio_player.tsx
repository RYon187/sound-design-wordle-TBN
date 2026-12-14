import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import decodeAudio from './audio_decoder';

interface AudioPlayerProps {
  src: string;
}

const WAVEFORM_BAR_COUNT = 96;

function getWaveformPeaks(audioBuffer: AudioBuffer): number[] {
  const samples = audioBuffer.getChannelData(0);
  const barCount = Math.min(WAVEFORM_BAR_COUNT, samples.length);
  const samplesPerBar = Math.ceil(samples.length / barCount);

  return Array.from({ length: barCount }, (_, barIndex) => {
    const start = barIndex * samplesPerBar;
    const end = Math.min(start + samplesPerBar, samples.length);
    let peak = 0;

    for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
      peak = Math.max(peak, Math.abs(samples[sampleIndex]));
    }

    return peak;
  });
}

function formatTime(seconds: number): string {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainingSeconds = String(safeSeconds % 60).padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

export function AudioPlayer({ src }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [waveformError, setWaveformError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    async function loadWaveform() {
      try {
        const response = await fetch(src, { signal: controller.signal });
        if (!response.ok) {
          throw new Error(`Failed to load waveform audio (${response.status})`);
        }

        const audioBuffer = await decodeAudio(await response.blob());
        if (!controller.signal.aborted) {
          setWaveform(getWaveformPeaks(audioBuffer));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setWaveformError(
            error instanceof Error ? error.message : 'Failed to load waveform audio'
          );
        }
      }
    }

    void loadWaveform();
    return () => controller.abort();
  }, [src]);

  const seekToTime = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;

    const clampedTime = Math.min(Math.max(time, 0), audio.duration);
    audio.currentTime = clampedTime;
    setCurrentTime(clampedTime);
  }, []);

  const seekToPointer = useCallback((clientX: number) => {
    const audio = audioRef.current;
    const waveformElement = waveformRef.current;
    if (!audio || !waveformElement || !Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }

    const bounds = waveformElement.getBoundingClientRect();
    const progress = Math.min(Math.max((clientX - bounds.left) / bounds.width, 0), 1);
    seekToTime(progress * audio.duration);
  }, [seekToTime]);

  const togglePlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    setPlaybackError(null);
    if (audio.paused) {
      try {
        await audio.play();
      } catch (error) {
        setPlaybackError(
          error instanceof Error ? error.message : 'Failed to play audio'
        );
      }
    } else {
      audio.pause();
    }
  }, []);

  const handlePlayheadPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    isDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekToPointer(event.clientX);
  };

  const handlePlayheadPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current) {
      seekToPointer(event.clientX);
    }
  };

  const handlePlayheadPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handlePlayheadKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 1;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekToTime(currentTime - step);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekToTime(currentTime + step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      seekToTime(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      seekToTime(duration);
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <section className="audio-player" aria-label="Audio player">
      <audio
        ref={audioRef}
        className="audio-element"
        src={src}
        preload="metadata"
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => setPlaybackError('Unable to load the audio file')}
      />

      <div
        ref={waveformRef}
        className="audio-waveform"
        title="Click to play or pause. Drag the playhead to seek."
        onClick={() => void togglePlayback()}
      >
        {waveform.length > 0 ? (
          <div className="waveform-bars" aria-hidden="true">
            {waveform.map((peak, index) => (
              <span
                className="waveform-bar"
                key={index}
                style={{ height: `${Math.max(5, peak * 100)}%` }}
              />
            ))}
          </div>
        ) : (
          <p className="waveform-message">
            {waveformError ?? 'Loading waveform...'}
          </p>
        )}

        <div
          className="waveform-playhead"
          role="slider"
          aria-label="Audio position"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={currentTime}
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          tabIndex={0}
          style={{ left: `${progressPercent}%` }}
          onClick={(event) => event.stopPropagation()}
          onPointerDown={handlePlayheadPointerDown}
          onPointerMove={handlePlayheadPointerMove}
          onPointerUp={handlePlayheadPointerUp}
          onPointerCancel={handlePlayheadPointerUp}
          onKeyDown={handlePlayheadKeyDown}
        />
      </div>

      <div className="audio-player-controls">
        <div className="audio-time" aria-live="off">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
        <label className="audio-volume-control">
          <span>Volume</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            aria-label="Volume"
            onChange={(event) => {
              const nextVolume = Number(event.currentTarget.value);
              setVolume(nextVolume);
              if (audioRef.current) {
                audioRef.current.volume = nextVolume;
              }
            }}
          />
        </label>
        <button
          className="audio-toggle-button"
          type="button"
          onClick={() => void togglePlayback()}
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
      </div>

      {playbackError && <p className="audio-player-error">{playbackError}</p>}
    </section>
  );
}
