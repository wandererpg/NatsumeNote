import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../src/renderer/src/theme/themes';

const ast = postcss.parse(readFileSync('src/renderer/src/styles/globals.css', 'utf8'));

function tokensFor(id: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  ast.walkRules(rule => {
    if (rule.selector === `[data-theme="${id}"]`) {
      rule.walkDecls(decl => { tokens[decl.prop] = decl.value; });
    }
  });
  return tokens;
}

function luminance(hex: string): number {
  const linear = hex.slice(1).match(/../g)!.map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('light background readability', () => {
  it('preserves blue and pink themes separately from the two new neutral palettes', () => {
    expect(tokensFor('aquarium-glass')['--ink-0']).toBe('#dff4f7');
    expect(tokensFor('scrapbook-diary')['--ink-0']).toBe('#f5e9ec');
    const ids = ['aquarium-glass', 'scrapbook-diary', 'rain-afterglow', 'neon-terminal'];
    expect(new Set(ids.map(id => tokensFor(id)['--ink-0'])).size).toBe(4);
    for (const id of ids) expect(tokensFor(id)['--paper-0']).toBe(THEMES.find(theme => theme.id === id)?.primaryTextColor);
  });
  it.each(THEMES.filter(theme => ['rain-afterglow', 'neon-terminal'].includes(theme.id)))('$name keeps text readable on every large surface', theme => {
    const tokens = tokensFor(theme.id);
    expect(tokens['--paper-0']).toBe(theme.primaryTextColor);
    for (const surface of ['--ink-0', '--panel-bg', '--panel-strong', '--panel-soft', '--ink-2']) {
      expect(luminance(tokens[surface]), surface).toBeGreaterThan(0.78);
      for (const text of ['--paper-0', '--muted-0', '--muted-1', '--teal-0']) {
        expect(contrast(tokens[text], tokens[surface]), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast('#ffffff', tokens['--teal-0'])).toBeGreaterThanOrEqual(4.5);
    expect(tokens['--theme-font']).not.toMatch(/cursive|Georgia|Print|Condensed/);
  });
});
