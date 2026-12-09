import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Music2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';

import type { PlayMode, Track } from '../../../../shared/types';
import { toCoverUrl } from '../../../../shared/cover-url';
import {
  buildMelodyWavePaths,
  MELODY_BAR_COUNT,
  MELODY_WAVE_HEIGHT,
  MELODY_WAVE_WIDTH,
  MelodyAnalyser,
  synthesizeMelodyBands,
} from '../../player/melodyAnalyser';
import { playerEngine } from '../../stores/playerStore';
import { formatDuration } from '../library/TrackRow';
import { FlowSlider } from '../ui/FlowSlider';

export interface PlayerBarState {
  currentTrack: Track | null;
  isPlaying: boolean;
  volume: number;
  progress: number;
  duration: number | null;
  currentTime: number;
  playMode: PlayMode;
}

export interface PlayerBarProps {
  coverPath?: string | null;
  playerState?: Partial<PlayerBarState>;
  currentTrack?: Track | null;
  isPlaying?: boolean;
  volume?: number;
  progress?: number;
  duration?: number | null;
  currentTime?: number;
  playMode?: PlayMode;
  onPlay?: () => void;
  onTogglePlay?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onSeek?: (progress: number) => void;
  onVolumeChange?: (volume: number) => void;
  onPlayModeChange?: (mode: PlayMode) => void;
}

function initials(name: string): string {
  return name.trim().slice(0, 2).toUpperCase() || 'GM';
}

const modes: PlayMode[] = ['sequential', 'random', 'single-loop', 'list-loop'];

function modeLabel(mode: PlayMode): string {
  if (mode === 'random') return '随机播放';
  if (mode === 'single-loop') return '单曲循环';
  if (mode === 'list-loop') return '列表循环';
  return '顺序播放';
}

function modeIcon(mode: PlayMode) {
  if (mode === 'random') return Shuffle;
  if (mode === 'single-loop') return Repeat1;
  return Repeat;
}

export function PlayerBar({
  coverPath,
  playerState,
  currentTrack: currentTrackProp,
  isPlaying: isPlayingProp = false,
  volume: volumeProp = 0.8,
  progress: progressProp = 0,
  duration: durationProp = null,
  currentTime: currentTimeProp = 0,
  playMode: playModeProp = 'list-loop',
  onPlay,
  onTogglePlay,
  onPrevious,
  onNext,
  onSeek,
  onVolumeChange,
  onPlayModeChange,
}: PlayerBarProps) {
  const currentTrack = playerState?.currentTrack ?? currentTrackProp ?? null;
  const isPlaying = playerState?.isPlaying ?? isPlayingProp;
  const volume = playerState?.volume ?? volumeProp;
  const progress = playerState?.progress ?? progressProp;
  const duration = playerState?.duration ?? durationProp;
  const currentTime = playerState?.currentTime ?? currentTimeProp;
  const playMode = playerState?.playMode ?? playModeProp;
  const ModeIcon = modeIcon(playMode);
  const progressPercent = Number.isFinite(progress)
    ? Math.min(100, Math.max(0, progress <= 1 ? progress * 100 : progress))
    : 0;
  const [isSeeking, setIsSeeking] = useState(false);
  const waveUid = useId().replace(/:/g, '');
  const waveGradId = `melody-grad-${waveUid}`;
  const wavePlayedClipId = `melody-played-${waveUid}`;
  const waveUnplayedClipId = `melody-unplayed-${waveUid}`;
  const initialWave = useMemo(
    () => buildMelodyWavePaths(
      synthesizeMelodyBands(currentTrack?.id ?? 'idle', currentTime, progressPercent, 0, MELODY_BAR_COUNT),
      progressPercent,
      0,
      currentTime,
    ),
    [currentTrack?.id, progressPercent],
  );
  const unplayedPathRef = useRef<SVGPathElement | null>(null);
  const playedPathRef = useRef<SVGPathElement | null>(null);
  const echoPathRef = useRef<SVGPathElement | null>(null);
  const ribbonPathRef = useRef<SVGPathElement | null>(null);
  const playedClipRectRef = useRef<SVGRectElement | null>(null);
  const unplayedClipRectRef = useRef<SVGRectElement | null>(null);
  const waveGradRef = useRef<SVGLinearGradientElement | null>(null);
  const waveHeadRef = useRef<HTMLSpanElement | null>(null);
  const analyserRef = useRef<MelodyAnalyser | null>(null);
  const telemetryRef = useRef({ trackId: currentTrack?.id ?? '', currentTime, progressPercent });
  telemetryRef.current = { trackId: currentTrack?.id ?? '', currentTime, progressPercent };

  useEffect(() => {
    const applyWave = (bands: readonly number[], clockMs: number, timeSec: number, pct: number) => {
      const wave = buildMelodyWavePaths(bands, pct, clockMs, timeSec);
      unplayedPathRef.current?.setAttribute('d', wave.primaryD);
      playedPathRef.current?.setAttribute('d', wave.primaryD);
      echoPathRef.current?.setAttribute('d', wave.echoD);
      ribbonPathRef.current?.setAttribute('d', wave.ribbonD);
      playedClipRectRef.current?.setAttribute('width', String(wave.headX));
      unplayedClipRectRef.current?.setAttribute('x', String(wave.headX));
      unplayedClipRectRef.current?.setAttribute('width', String(Math.max(0, MELODY_WAVE_WIDTH - wave.headX)));
      if (waveHeadRef.current) {
        waveHeadRef.current.style.left = `${((wave.headX / MELODY_WAVE_WIDTH) * 100).toFixed(2)}%`;
        waveHeadRef.current.style.top = `${((wave.headY / MELODY_WAVE_HEIGHT) * 100).toFixed(2)}%`;
      }
      const shift = -((clockMs * 0.085) % MELODY_WAVE_WIDTH);
      waveGradRef.current?.setAttribute('gradientTransform', `translate(${shift.toFixed(2)} 0)`);
    };

    const reducedMotion = typeof window !== 'undefined'
      && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (!isPlaying || !currentTrack || reducedMotion) {
      analyserRef.current?.detach();
      return;
    }

    if (!analyserRef.current) analyserRef.current = new MelodyAnalyser(MELODY_BAR_COUNT);
    let rafId = 0;

    const frame = (clockMs: number) => {
      const { trackId, currentTime: nowTime, progressPercent: nowProgress } = telemetryRef.current;
      const bands = analyserRef.current!.sample(
        playerEngine.getAudioElement(),
        trackId,
        nowTime,
        nowProgress,
        clockMs,
      );
      applyWave(bands, clockMs, nowTime, nowProgress);
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      analyserRef.current?.detach();
    };
  }, [isPlaying, currentTrack?.id]);

  const toggle = onTogglePlay ?? onPlay;
  const nextMode = () => {
    const index = modes.indexOf(playMode);
    onPlayModeChange?.(modes[(index + 1) % modes.length]);
  };
  const seekWithKeyboard = (event: React.KeyboardEvent<HTMLInputElement>) => {
    let next: number | null = null;
    const fiveSeconds = duration && duration > 0 ? (5 / duration) * 100 : 5;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = progressPercent + fiveSeconds;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = progressPercent - fiveSeconds;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = 100;
    if (next === null) return;
    event.preventDefault();
    onSeek?.(Math.min(100, Math.max(0, next)));
  };

  return (
    <footer className="player-bar" data-testid="player-bar">
      <div className="player-bar__track">
        <div
          className={`player-bar__art${currentTrack ? ' has-track' : ''}${isPlaying && currentTrack ? ' is-spinning' : ''}`}
          aria-hidden="true"
        >
          {currentTrack ? (
            <div className={`player-bar__art-disc${isPlaying ? ' is-spinning' : ''}`} key={currentTrack.id}>
              {coverPath ? <img key={coverPath} src={toCoverUrl(coverPath)} alt="" /> : (
                <span className="player-bar__art-initials">{initials(currentTrack.displayName)}</span>
              )}
              {coverPath && <span className="player-bar__art-hole" />}
            </div>
          ) : <Music2 className="player-bar__art-empty" size={24} strokeWidth={1.5} aria-hidden="true" />}
        </div>
        <div className="player-bar__track-copy" key={currentTrack?.id ?? 'idle'}>
          <span className="player-bar__title" title={currentTrack?.displayName ?? undefined}>{currentTrack?.displayName ?? '尚未播放曲目'}</span>
          {currentTrack?.gameName && <span className="player-bar__work" title={currentTrack.gameName}>{currentTrack.gameName}</span>}
        </div>
      </div>

      <div className="player-bar__center">
        <div className="player-bar__controls">
          <button className="icon-button" type="button" aria-label="上一首" title="上一首" disabled={!currentTrack} onClick={onPrevious}>
            <SkipBack size={17} fill="currentColor" aria-hidden="true" />
          </button>
          <button className="player-bar__play" type="button" aria-label={isPlaying ? '暂停' : '播放'} title={currentTrack ? isPlaying ? '暂停' : '播放' : '请先选择一首曲目'} disabled={!currentTrack} onClick={toggle}>
            <span className="player-bar__play-glyph" key={isPlaying ? 'pause' : 'play'}>{isPlaying ? <Pause size={18} fill="currentColor" aria-hidden="true" /> : <Play size={18} fill="currentColor" aria-hidden="true" />}</span>
          </button>
          <button className="icon-button" type="button" aria-label="下一首" title="下一首" disabled={!currentTrack} onClick={onNext}>
            <SkipForward size={17} fill="currentColor" aria-hidden="true" />
          </button>
        </div>
        <div className="player-bar__progress">
          <span className="player-bar__time">{formatDuration(currentTime)}</span>
          <div className={`player-bar__progress-track${isSeeking ? ' is-seeking' : ''}${isPlaying ? ' is-playing' : ''}`}>
            <div className="player-bar__melody" data-testid="player-melody" aria-hidden="true">
              <svg
                className="player-bar__melody-svg"
                viewBox={`0 0 ${MELODY_WAVE_WIDTH} ${MELODY_WAVE_HEIGHT}`}
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient
                    id={waveGradId}
                    ref={waveGradRef}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    y1="0"
                    x2={String(MELODY_WAVE_WIDTH * 2)}
                    y2="0"
                  >
                    <stop offset="0%" stopColor="var(--slider-flow-a)" />
                    <stop offset="12.5%" stopColor="var(--slider-flow-b)" />
                    <stop offset="25%" stopColor="var(--slider-flow-c)" />
                    <stop offset="37.5%" stopColor="var(--slider-flow-b)" />
                    <stop offset="50%" stopColor="var(--slider-flow-a)" />
                    <stop offset="62.5%" stopColor="var(--slider-flow-b)" />
                    <stop offset="75%" stopColor="var(--slider-flow-c)" />
                    <stop offset="87.5%" stopColor="var(--slider-flow-b)" />
                    <stop offset="100%" stopColor="var(--slider-flow-a)" />
                  </linearGradient>
                  <clipPath id={wavePlayedClipId}>
                    <rect ref={playedClipRectRef} x="0" y="0" width={initialWave.headX} height={MELODY_WAVE_HEIGHT} />
                  </clipPath>
                  <clipPath id={waveUnplayedClipId}>
                    <rect
                      ref={unplayedClipRectRef}
                      x={initialWave.headX}
                      y="0"
                      width={Math.max(0, MELODY_WAVE_WIDTH - initialWave.headX)}
                      height={MELODY_WAVE_HEIGHT}
                    />
                  </clipPath>
                </defs>
                <path
                  ref={unplayedPathRef}
                  className="player-bar__melody-wave--unplayed"
                  d={initialWave.primaryD}
                  vectorEffect="non-scaling-stroke"
                  clipPath={`url(#${waveUnplayedClipId})`}
                />
                <g clipPath={`url(#${wavePlayedClipId})`}>
                  <path
                    ref={ribbonPathRef}
                    className="player-bar__melody-ribbon"
                    d={initialWave.ribbonD}
                    fill={`url(#${waveGradId})`}
                  />
                  <path
                    ref={echoPathRef}
                    className="player-bar__melody-wave--echo"
                    d={initialWave.echoD}
                    stroke={`url(#${waveGradId})`}
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    ref={playedPathRef}
                    className="player-bar__melody-wave--played"
                    d={initialWave.primaryD}
                    stroke={`url(#${waveGradId})`}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              </svg>
              {currentTrack && (
                <span
                  ref={waveHeadRef}
                  className="player-bar__melody-head"
                  style={{
                    left: `${((initialWave.headX / MELODY_WAVE_WIDTH) * 100).toFixed(2)}%`,
                    top: `${((initialWave.headY / MELODY_WAVE_HEIGHT) * 100).toFixed(2)}%`,
                  }}
                />
              )}
            </div>
            <div
              className={`player-bar__progress-fill${isPlaying ? ' is-playing' : ''}`}
              data-testid="player-progress-fill"
              style={{ width: `${progressPercent}%` }}
              aria-hidden="true"
            />
            <input
              className="progress-range"
              type="range"
              min={0}
              max={100}
              step={0.1}
              value={progressPercent}
              disabled={!currentTrack || !duration || duration <= 0}
              onPointerDown={() => setIsSeeking(true)}
              onPointerUp={() => setIsSeeking(false)}
              onBlur={() => setIsSeeking(false)}
              onChange={(event) => onSeek?.(Number(event.target.value))}
              onKeyDown={seekWithKeyboard}
              aria-label="播放进度"
              aria-valuetext={`${formatDuration(currentTime)} / ${formatDuration(duration)}`}
            />
          </div>
          <span className="player-bar__time">{formatDuration(duration)}</span>
        </div>
      </div>

      <div className="player-bar__utilities">
        <button className={`icon-button player-bar__mode${playMode !== 'sequential' ? ' is-active' : ''}`} type="button" aria-label={modeLabel(playMode)} title={modeLabel(playMode)} onClick={nextMode}>
          <ModeIcon size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <label className="volume-control">
          <Volume2 size={16} strokeWidth={1.8} aria-hidden="true" />
          <span className="sr-only">音量</span>
          <FlowSlider
            containerClassName="flow-slider--compact"
            className="volume-range"
            min={0}
            max={1}
            step={0.01}
            value={Math.max(0, Math.min(1, volume))}
            onChange={(event) => onVolumeChange?.(Number(event.target.value))}
            aria-label="音量"
          />
        </label>
      </div>
    </footer>
  );
}
