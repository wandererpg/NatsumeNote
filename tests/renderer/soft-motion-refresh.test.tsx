/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlayerBar } from '../../src/renderer/src/components/layout/PlayerBar';
import { TitleBar } from '../../src/renderer/src/components/layout/TitleBar';
import { TrackRow } from '../../src/renderer/src/components/library/TrackRow';
import { SettingsPanel } from '../../src/renderer/src/components/settings/SettingsPanel';
import { FlowSlider } from '../../src/renderer/src/components/ui/FlowSlider';
import { JournalWorkspace } from '../../src/renderer/src/features/journal/JournalWorkspace';
import {
  createBlankJournalPage,
  createJournalTextBlock,
  createJournalTrackBlock,
} from '../../src/renderer/src/features/journal/journal-model';
import {
  buildMelodyWavePaths,
  MELODY_BAR_COUNT,
  MELODY_WAVE_HEIGHT,
  MELODY_WAVE_WIDTH,
  MelodyAnalyser,
  synthesizeMelodyBands,
} from '../../src/renderer/src/player/melodyAnalyser';
import {
  APPEARANCE_CACHE_KEY,
  readCachedAppearance,
  writeCachedAppearance,
} from '../../src/renderer/src/theme/appearance-cache';
import { motionAllowed, runThemeTransition } from '../../src/renderer/src/theme/theme-transition';
import type { AppSettings, Game, Track } from '../../src/shared/types';

function makeTrack(id: string, displayName: string): Track {
  return {
    id,
    gameId: 'game-1',
    gameName: '夏日残响',
    filePath: `C:/Music/${id}.ogg`,
    fileName: `${id}.ogg`,
    customName: null,
    displayName,
    duration: 140,
    kind: 'music',
    format: 'ogg',
    fileSize: 2_048_000,
    fileHash: `hash-${id}`,
    trackNumber: 1,
    isFavorite: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const sampleGame: Game = {
  id: 'game-1',
  name: 'ATRI',
  coverPath: null,
  coverSource: null,
  folderPath: 'C:/Music/ATRI',
  trackCount: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('appearance cache and theme transitions', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'startViewTransition');
  });

  it('returns null on missing, corrupt, or unknown cached themes', () => {
    expect(readCachedAppearance()).toBeNull();
    window.localStorage.setItem(APPEARANCE_CACHE_KEY, '{not-json');
    expect(readCachedAppearance()).toBeNull();
    window.localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify({ themeId: 'unknown', fontColor: '#123456' }));
    expect(readCachedAppearance()).toBeNull();
  });

  it('persists valid cached themes and sanitizes non-hex font colors', () => {
    writeCachedAppearance({ themeId: 'velvet-theatre', fontColor: '#f5e9dc' });
    expect(readCachedAppearance()).toEqual({ themeId: 'velvet-theatre', fontColor: '#f5e9dc' });

    window.localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify({ themeId: 'amber-film', fontColor: 'red' }));
    expect(readCachedAppearance()).toEqual({ themeId: 'amber-film', fontColor: null });
  });

  it('checks keyboard modality and reduced-motion before enabling theme transitions', () => {
    const shell = document.createElement('div');
    shell.dataset.inputModality = 'pointer';
    const matchMedia = vi.fn().mockReturnValue({ matches: false });
    vi.stubGlobal('matchMedia', matchMedia);

    expect(motionAllowed(shell)).toBe(true);

    shell.dataset.inputModality = 'keyboard';
    expect(motionAllowed(shell)).toBe(false);

    shell.dataset.inputModality = 'pointer';
    matchMedia.mockReturnValue({ matches: true });
    expect(motionAllowed(shell)).toBe(false);
  });

  it('uses View Transitions when allowed and falls back to synchronous update otherwise', () => {
    const shell = document.createElement('div');
    shell.dataset.inputModality = 'pointer';
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));

    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return {};
    });
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startViewTransition,
    });

    const onUpdate = vi.fn();
    runThemeTransition(shell, onUpdate);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    shell.dataset.inputModality = 'keyboard';
    runThemeTransition(shell, onUpdate);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });
});

describe('NatsumeMusic sync: vinyl disc, dual-wave SVG, FlowSlider, equalizer, and sidebar toggle', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders the playing equalizer bars inside TrackRow only while playing', () => {
    const track = makeTrack('t-1', '朝の通学路');
    const { container, rerender } = render(
      <table>
        <tbody>
          <TrackRow track={track} index={0} isPlaying={false} />
        </tbody>
      </table>,
    );

    expect(container.querySelector('.track-row__eq')).not.toBeInTheDocument();

    rerender(
      <table>
        <tbody>
          <TrackRow track={track} index={0} isPlaying />
        </tbody>
      </table>,
    );

    const eq = container.querySelector('.track-row__eq');
    expect(eq).toBeInTheDocument();
    expect(eq?.querySelectorAll('i')).toHaveLength(3);
  });

  it('toggles sidebar collapse from TitleBar when onMenuClick is provided', () => {
    const onMenuClick = vi.fn();
    const { rerender } = render(
      <TitleBar searchText="" onSearchChange={vi.fn()} sidebarCollapsed={false} onMenuClick={onMenuClick} />,
    );
    const toggle = screen.getByRole('button', { name: '收起侧边栏' });
    fireEvent.click(toggle);
    expect(onMenuClick).toHaveBeenCalledTimes(1);

    rerender(<TitleBar searchText="" onSearchChange={vi.fn()} sidebarCollapsed onMenuClick={onMenuClick} />);
    expect(screen.getByRole('button', { name: '展开侧边栏' })).toBeInTheDocument();
  });

  it('spins the bottom-left cover disc while playing and pauses smoothly in place when paused', () => {
    const track = makeTrack('t-disc', '星屑のメロディ');
    const { container, rerender } = render(
      <PlayerBar
        coverPath="https://example.com/cover.png"
        playerState={{
          currentTrack: track,
          isPlaying: true,
          volume: 0.8,
          progress: 0.35,
          duration: 140,
          currentTime: 49,
          playMode: 'list-loop',
        }}
      />,
    );

    const art = container.querySelector('.player-bar__art');
    const disc = container.querySelector('.player-bar__art-disc');
    expect(art).toHaveClass('has-track', 'is-spinning');
    expect(disc).toHaveClass('is-spinning');
    expect(container.querySelector('.player-bar__art-hole')).toBeInTheDocument();

    rerender(
      <PlayerBar
        coverPath="https://example.com/cover.png"
        playerState={{
          currentTrack: track,
          isPlaying: false,
          volume: 0.8,
          progress: 0.35,
          duration: 140,
          currentTime: 49,
          playMode: 'list-loop',
        }}
      />,
    );

    expect(art).toHaveClass('has-track');
    expect(art).not.toHaveClass('is-spinning');
    expect(disc).not.toHaveClass('is-spinning');
  });

  it('drives center SVG melody wave curves during playback and falls back safely without captureStream', () => {
    const bandsAtStart = synthesizeMelodyBands('song-a', 2.5, 0.3, 1200);
    const bandsLater = synthesizeMelodyBands('song-a', 3.4, 0.65, 2400);
    expect(bandsAtStart).toHaveLength(MELODY_BAR_COUNT);
    expect(bandsAtStart.every((value) => value >= 0.16 && value <= 1)).toBe(true);
    expect(bandsLater).not.toEqual(bandsAtStart);

    const waveAtStart = buildMelodyWavePaths(bandsAtStart, 48, 0, 2.5);
    const waveLater = buildMelodyWavePaths(bandsLater, 48, 1500, 3.4);
    expect(waveAtStart.primaryD.startsWith('M0.00,')).toBe(true);
    expect(waveAtStart.echoD.startsWith('M0.00,')).toBe(true);
    expect(waveAtStart.ribbonD.endsWith('Z')).toBe(true);
    expect(waveAtStart.headX).toBeCloseTo(MELODY_WAVE_WIDTH * 0.48, 1);
    expect(waveAtStart.headY).toBeGreaterThanOrEqual(0);
    expect(waveAtStart.headY).toBeLessThanOrEqual(MELODY_WAVE_HEIGHT);
    expect(waveLater.primaryD).not.toBe(waveAtStart.primaryD);

    const analyser = new MelodyAnalyser();
    const sampled = analyser.sample(document.createElement('audio'), 'song-a', 1.2, 0.5, 800);
    expect(sampled).toHaveLength(MELODY_BAR_COUNT);
    analyser.detach();

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const track = makeTrack('t-melody', '雨音シンフォニア');
    const { container } = render(
      <PlayerBar
        playerState={{
          currentTrack: track,
          isPlaying: true,
          volume: 0.6,
          progress: 0.5,
          duration: 120,
          currentTime: 60,
          playMode: 'list-loop',
        }}
      />,
    );

    const melody = screen.getByTestId('player-melody');
    const playedWave = melody.querySelector('.player-bar__melody-wave--played');
    const unplayedWave = melody.querySelector('.player-bar__melody-wave--unplayed');
    const grad = melody.querySelector('linearGradient');
    expect(melody.querySelector('.player-bar__melody-svg')).toBeInTheDocument();
    expect(melody.querySelector('.player-bar__melody-wave--echo')).toBeInTheDocument();
    expect(melody.querySelector('.player-bar__melody-ribbon')).toBeInTheDocument();
    expect(container.querySelector('.player-bar__progress-track')).toHaveClass('is-playing');
    expect(rafCallbacks.length).toBeGreaterThan(0);

    const initialPath = playedWave?.getAttribute('d');
    rafCallbacks[0](1500);
    const updatedPath = playedWave?.getAttribute('d');
    expect(updatedPath).toBeTruthy();
    expect(updatedPath).not.toBe(initialPath);
    expect(unplayedWave?.getAttribute('d')).toBe(updatedPath);
    expect(grad?.getAttribute('gradientTransform')).toMatch(/^translate\(-?\d+\.\d+ 0\)$/);

    cleanup();
    expect(cancelSpy).toHaveBeenCalled();
  });

  it('uses FlowSlider with theme flowing fill on PlayerBar volume and all SettingsPanel range controls', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <FlowSlider min={0} max={40} step={1} value={12} onChange={onChange} aria-label="背景模糊度" />,
    );

    const slider = screen.getByRole('slider', { name: '背景模糊度' });
    const wrapper = container.querySelector('.flow-slider')!;
    const fill = container.querySelector('.flow-slider__fill')!;
    expect(fill).toHaveStyle({ width: '30%' });

    fireEvent.pointerDown(slider);
    expect(wrapper).toHaveClass('is-dragging');
    fireEvent.pointerUp(slider);
    expect(wrapper).not.toHaveClass('is-dragging');

    fireEvent.change(slider, { target: { value: '20' } });
    expect(onChange).toHaveBeenCalled();

    const baseSettings: AppSettings = {
      libraryPath: 'C:/Music',
      volume: 0.75,
      playMode: 'list-loop',
      lastTrackId: null,
      voiceThresholdSeconds: 25,
      themeId: 'aquarium-glass',
      fontColor: null,
      background: { imagePath: null, blur: 12, dim: 0.42, scale: 120, positionX: 50, positionY: 50 },
    };

    rerender(<SettingsPanel settings={baseSettings} onClose={vi.fn()} onSave={vi.fn()} />);
    const settingsSliders = screen.getAllByRole('slider');
    expect(settingsSliders).toHaveLength(6);
    for (const input of settingsSliders) {
      expect(input).toHaveClass('flow-slider__input');
      expect(input.closest('.flow-slider')?.querySelector('.flow-slider__fill')).toBeInTheDocument();
    }
  });
});

describe('redesigned JournalWorkspace studio interactions', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('exposes contextual quick-actions on selected cards, paper swatches, pattern chips, and playable Memory Mode', async () => {
    const track = makeTrack('song-1', 'Dear Moments');
    const page1 = {
      ...createBlankJournalPage(sampleGame.id, 'p1', '夏日的风'),
      blocks: [
        createJournalTextBlock('note-1', 64, 150),
        createJournalTrackBlock('track-1', track.id, 30, 120, 360),
      ],
    };
    const page2 = createBlankJournalPage(sampleGame.id, 'p2', '第二页');
    const onPlayTrack = vi.fn();
    Object.defineProperty(window, 'galMusic', {
      configurable: true,
      value: {
        getJournalPages: vi.fn().mockResolvedValue([page1, page2]),
        getJournalAssets: vi.fn().mockResolvedValue([]),
        saveJournalPage: vi.fn().mockImplementation(async (draft) => ({ ...page1, ...draft, revision: draft.revision + 1 })),
      },
    });

    const { container } = render(
      <JournalWorkspace game={sampleGame} tracks={[track]} onPlayTrack={onPlayTrack} onSeekTo={vi.fn()} />,
    );

    await screen.findByLabelText('手账页面标题');

    // Open inspector to test paper swatches & pattern chips
    fireEvent.click(screen.getByRole('button', { name: '切换属性面板' }));
    fireEvent.click(screen.getByRole('button', { name: '夜读炭' }));
    expect(container.querySelector('.journal-canvas')).toHaveClass('is-dark-paper');

    fireEvent.click(screen.getByRole('button', { name: '点阵纸' }));
    expect(container.querySelector('.journal-canvas')).toHaveClass('journal-canvas--dots');

    // Focus the sticky note -> contextual quick bar appears
    fireEvent.focus(screen.getByLabelText('手账文字'));
    expect(screen.getByRole('toolbar', { name: '便签快捷操作' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '右转 5°' }));
    const blockEl = container.querySelector('[data-journal-block="note-1"]') as HTMLElement;
    expect(blockEl.style.transform).toContain('rotate(5deg)');

    // Quick lock -> shows quick unlock button even while locked
    fireEvent.click(screen.getByRole('button', { name: '快速锁定' }));
    expect(screen.getByRole('button', { name: '快速解锁' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '快速解锁' }));

    // Rich Memory Mode: play embedded track + turn page with ArrowRight
    fireEvent.click(screen.getByRole('button', { name: '记忆模式' }));
    const dialog = screen.getByRole('dialog', { name: '记忆模式' });
    fireEvent.click(screen.getByRole('button', { name: '播放 Dear Moments' }));
    expect(onPlayTrack).toHaveBeenCalledWith(track);

    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: '第二页' })).toBeInTheDocument();
  });
});
