import { flushSync } from 'react-dom';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => unknown;
};

/** Whether decorative motion is allowed for the shell's current input mode. */
export function motionAllowed(shell: HTMLElement | null | undefined): boolean {
  if (typeof window === 'undefined') return false;
  return shell?.dataset.inputModality !== 'keyboard'
    && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
}

/**
 * Cross-fade the whole window while the palette changes. Chromium's View
 * Transitions snapshot the old frame, so every surface eases together instead
 * of each element snapping at a different time. Keyboard users, reduced-motion
 * users and runtimes without the API get the change immediately.
 */
export function runThemeTransition(shell: HTMLElement | null | undefined, update: () => void): void {
  const doc = typeof document === 'undefined' ? undefined : document as ViewTransitionDocument;
  if (!doc?.startViewTransition || !motionAllowed(shell)) {
    update();
    return;
  }
  try {
    doc.startViewTransition(() => { flushSync(update); });
  } catch {
    update();
  }
}
