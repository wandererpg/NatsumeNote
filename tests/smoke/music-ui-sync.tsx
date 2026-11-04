import { createRoot } from 'react-dom/client';
import App from '../../src/renderer/src/App';
import { createBlankJournalPage, createJournalTextBlock } from '../../src/renderer/src/features/journal/journal-model';
import type { AppSettings, Game, JournalPage, Track } from '../../src/shared/types';
import { reinaTagKey, type ReinaTag } from '../../src/shared/reina';
import '../../src/renderer/src/styles/globals.css';

// Fictional, in-memory data only. This fixture never opens the desktop bridge.
const games: Game[] = ['夏日回忆', '冬日旋律', '星空下的约定'].map((name, index) => ({
  id: `sample-${index}`, name, folderPath: `C:/Synthetic/${index}`, coverPath: null,
  coverSource: null, trackCount: 6, createdAt: '', updatedAt: '',
}));
const tracks: Track[] = games.flatMap(game => Array.from({ length: 6 }, (_, index) => ({
  id: `${game.id}-${index}`, gameId: game.id, gameName: game.name,
  filePath: `${game.folderPath}/${index}.ogg`, fileName: `${index}.ogg`,
  displayName: ['回忆中的钢琴曲', '黄昏的街道', '与你相遇的清晨', '故事的下一页', '重逢时的问候', '最后的约定'][index],
  customName: null, kind: index < 4 ? 'music' : 'voice', duration: 150 + index,
  format: index === 1 ? 'flac' : 'ogg', fileSize: 3500000, fileHash: `${game.id}-${index}`,
  trackNumber: index + 1, isFavorite: index === 0, createdAt: '', updatedAt: '',
})));
const gameTags: ReinaTag[] = [
  { name: '剧情', provider: 'vndb' },
  { name: '校园', provider: 'bangumi' },
];
const tagsByGame = [[gameTags[0]], gameTags, [gameTags[1]]];
const pages = new Map<string, JournalPage[]>();
for (const game of games) pages.set(game.id, [{
  ...createBlankJournalPage(game.id, `${game.id}-page`, '初夏的记忆'),
  blocks: [{ ...createJournalTextBlock(`${game.id}-note`, 48, 140), text: `${game.name}\n记住这一刻的旋律。` }],
}]);
let settings: AppSettings = {
  libraryPath: 'C:/Synthetic', volume: .65, playMode: 'list-loop', lastTrackId: null,
  voiceThresholdSeconds: 25, themeId: 'rain-afterglow', fontColor: null,
  background: { imagePath: null, blur: 12, dim: .42, scale: 100, positionX: 50, positionY: 50 },
};
Object.defineProperty(window, 'galMusic', { configurable: true, value: {
  getGames: async () => games,
  getGameTags: async () => gameTags,
  filterGamesByTags: async (selected: string[]) => {
    await new Promise(resolve => setTimeout(resolve, 80));
    return games.filter((_game, index) => selected.every(key => tagsByGame[index].some(tag => reinaTagKey(tag) === key)));
  },
  getPlaylists: async () => [],
  getTracks: async (query: { gameId?: string; kind?: string; section?: string }) => {
    await new Promise(resolve => setTimeout(resolve, 80));
    return tracks.filter(track => (!query.gameId || track.gameId === query.gameId)
      && (!query.kind || track.kind === query.kind) && (query.section !== 'favorites' || track.isFavorite));
  },
  getSettings: async () => settings,
  saveSettings: async (changes: Partial<AppSettings>) => { settings = { ...settings, ...changes }; },
  setSetting: async () => {},
  getGameMetadata: async (gameId: string) => ({ gameId, coverSource: null, sources: [] }),
  getJournalPages: async (gameId: string) => pages.get(gameId) ?? [],
  getJournalAssets: async () => [],
  saveJournalPage: async (page: JournalPage) => {
    const saved = { ...page, revision: page.revision + 1 };
    pages.set(page.gameId, (pages.get(page.gameId) ?? []).map(item => item.id === page.id ? saved : item));
    return saved;
  },
  cancelAppearancePreview: async () => {},
  onPlayerStateChange: () => () => {},
  onPlayerTimeUpdate: () => () => {},
  onPlayerError: () => () => {},
} });
createRoot(document.getElementById('root')!).render(<App />);
