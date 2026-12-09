import type { ThemeId } from '../../../shared/types';
import { THEME_IDS } from '../../../shared/types';

/**
 * The last applied theme is cached locally so the first frame after launch
 * already uses it, instead of flashing the default palette while the async
 * settings bridge answers. Only non-sensitive appearance values are stored.
 */
export const APPEARANCE_CACHE_KEY = 'natsume-note:appearance';

export interface CachedAppearance {
  themeId: ThemeId;
  fontColor: string | null;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readCachedAppearance(): CachedAppearance | null {
  try {
    const raw = storage()?.getItem(APPEARANCE_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<CachedAppearance>;
    if (!THEME_IDS.includes(value.themeId as ThemeId)) return null;
    const fontColor = typeof value.fontColor === 'string' && /^#[0-9a-f]{6}$/i.test(value.fontColor) ? value.fontColor : null;
    return { themeId: value.themeId as ThemeId, fontColor };
  } catch {
    return null;
  }
}

export function writeCachedAppearance(appearance: CachedAppearance): void {
  try {
    storage()?.setItem(APPEARANCE_CACHE_KEY, JSON.stringify({ themeId: appearance.themeId, fontColor: appearance.fontColor ?? null }));
  } catch {
    // Storage can be unavailable (private mode, quota); the cache is optional.
  }
}
