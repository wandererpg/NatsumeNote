/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import App from '../../src/renderer/src/App';
import { useLibraryStore } from '../../src/renderer/src/stores/libraryStore';
import { useUiStore } from '../../src/renderer/src/stores/uiStore';
import type { GalMusicAPI } from '../../src/shared/ipc';
import type { Game } from '../../src/shared/types';

const games: Game[] = ['夏日回忆', '冬日旋律', '星空约定'].map((name, index) => ({
  id: `game-${index}`, name, coverPath: null, coverSource: null,
  trackCount: 0, createdAt: '', updatedAt: '',
}));
const tags = [{ name: '剧情', provider: 'vndb' }, { name: '校园', provider: 'bangumi' }];
const filterGames = vi.fn();

beforeEach(() => {
  useLibraryStore.getState().reset();
  useUiStore.getState().reset();
  filterGames.mockReset().mockImplementation(async (selected: string[]) => (
    selected.length === 2 ? [games[1]] : games.slice(0, 2)
  ));
  window.galMusic = {
    getGames: vi.fn().mockResolvedValue(games),
    getPlaylists: vi.fn().mockResolvedValue([]),
    getTracks: vi.fn().mockResolvedValue([]),
    getSettings: vi.fn().mockResolvedValue({ libraryPath: 'C:/Music', volume: 0.8, playMode: 'list-loop' }),
    getGameTags: vi.fn().mockResolvedValue(tags),
    filterGamesByTags: filterGames,
    onPlayerStateChange: () => () => {},
    onPlayerTimeUpdate: () => () => {},
    onPlayerError: () => () => {},
  } as unknown as GalMusicAPI;
});
afterEach(() => cleanup());

async function openFilter() {
  fireEvent.click(await screen.findByRole('button', { name: /筛选游戏/ }));
  const dialog = screen.getByRole('dialog', { name: '筛选游戏' });
  await within(dialog).findByRole('button', { name: '剧情 · VNDB' });
  return dialog;
}

it('puts the filter beside import and applies the draft only after confirmation', async () => {
  render(<App />);
  await screen.findByTestId('game-item-game-2');
  const trigger = screen.getByRole('button', { name: '筛选游戏' });
  const importButton = within(trigger.parentElement!).getByRole('button', { name: '导入游戏' });
  expect(trigger.parentElement).toBe(importButton.parentElement);
  expect(trigger.compareDocumentPosition(importButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole('button', { name: '剧情 · VNDB' })).not.toBeInTheDocument();

  let dialog = await openFilter();
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  expect(filterGames).not.toHaveBeenCalled();
  expect(screen.getByTestId('game-item-game-2')).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  dialog = await openFilter();
  expect(within(dialog).getByRole('button', { name: '剧情 · VNDB' })).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确定筛选' }));
  await waitFor(() => expect(filterGames).toHaveBeenCalledWith(['vndb:剧情']));
  await waitFor(() => expect(screen.queryByTestId('game-item-game-2')).not.toBeInTheDocument());
  expect(screen.getByTestId('game-item-game-0')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '筛选游戏（1）' })).toBeInTheDocument();
});

it('confirms multiple tags together, combines search, and clears back to all games', async () => {
  render(<App />);
  let dialog = await openFilter();
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '校园 · Bangumi' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确定筛选' }));
  await waitFor(() => expect(filterGames).toHaveBeenCalledWith(['vndb:剧情', 'bangumi:校园']));
  await screen.findByTestId('game-item-game-1');
  expect(screen.queryByTestId('game-item-game-0')).not.toBeInTheDocument();
  expect(screen.queryByTestId('game-item-game-2')).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '夏日' } });
  expect(await screen.findByText('没有找到对应作品')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });

  dialog = await openFilter();
  expect(within(dialog).getByRole('button', { name: '校园 · Bangumi' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(within(dialog).getByRole('button', { name: '清空筛选' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确定筛选' }));
  await screen.findByTestId('game-item-game-0');
  expect(screen.getByTestId('game-item-game-2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '筛选游戏' })).toBeInTheDocument();
});

it('keeps the filter available while loading and allows retry after a failed query', async () => {
  let rejectFilter!: (reason: Error) => void;
  filterGames.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectFilter = reject; }));
  render(<App />);
  const dialog = await openFilter();
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确定筛选' }));
  expect(await screen.findByRole('status')).toHaveTextContent('正在筛选作品');
  expect(screen.getByRole('button', { name: /筛选游戏/ })).toBeEnabled();
  await act(async () => rejectFilter(new Error('标签读取失败')));
  expect(await screen.findByRole('alert')).toHaveTextContent('标签读取失败');
  expect(screen.queryByTestId('game-item-game-2')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '重试' }));
  await screen.findByTestId('game-item-game-0');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('discards changes on Escape, traps focus, and restores the trigger', async () => {
  render(<App />);
  await screen.findByTestId('game-item-game-0');
  const trigger = screen.getByRole('button', { name: '筛选游戏' });
  trigger.focus();
  const dialog = await openFilter();
  expect(dialog.parentElement?.parentElement).toBe(screen.getByTestId('app-shell'));
  const close = within(dialog).getByRole('button', { name: '关闭筛选' });
  const confirm = within(dialog).getByRole('button', { name: '确定筛选' });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(confirm).toHaveFocus();
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  fireEvent.keyDown(confirm, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(filterGames).not.toHaveBeenCalled();
});

it('shows an empty tag state and a useful empty result after applying', async () => {
  window.galMusic.getGameTags = vi.fn().mockResolvedValue([]);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: '筛选游戏' }));
  expect(await screen.findByText('暂无可用标签')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '取消' }));
  window.galMusic.getGameTags = vi.fn().mockResolvedValue(tags);
  fireEvent(window, new Event('reina-tags-changed'));
  filterGames.mockResolvedValue([]);
  const dialog = await openFilter();
  fireEvent.click(within(dialog).getByRole('button', { name: '剧情 · VNDB' }));
  fireEvent.click(within(dialog).getByRole('button', { name: '确定筛选' }));
  expect(await screen.findByText('没有找到对应作品')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /筛选游戏/ })).toBeEnabled();
});

it('keeps all games available when loading optional tags fails', async () => {
  window.galMusic.getGameTags = vi.fn().mockRejectedValue(new Error('无法读取标签'));
  render(<App />);
  await screen.findByTestId('game-item-game-2');
  fireEvent.click(screen.getByRole('button', { name: '筛选游戏' }));
  const dialog = screen.getByRole('dialog', { name: '筛选游戏' });
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('无法读取标签');
  window.galMusic.getGameTags = vi.fn().mockResolvedValue(tags);
  fireEvent.click(within(dialog).getByRole('button', { name: '重试' }));
  expect(await within(dialog).findByRole('button', { name: '剧情 · VNDB' })).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.getByTestId('game-item-game-2')).toBeInTheDocument();
});
