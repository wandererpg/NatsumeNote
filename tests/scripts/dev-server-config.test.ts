import { describe, expect, it } from 'vitest';

import config from '../../electron.vite.config';

describe('electron-vite dev server config', () => {
  it('binds the renderer dev server to IPv4 127.0.0.1 so Electron does not hit ERR_CONNECTION_REFUSED on Windows', async () => {
    const rendererExport = config.renderer;
    const rendererConfig = typeof rendererExport === 'function'
      ? await rendererExport({ command: 'serve', mode: 'development' })
      : await rendererExport;

    expect(rendererConfig?.server?.host).toBe('127.0.0.1');
  });
});
