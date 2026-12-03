/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { COLOR, FONT_SIZE, font, withAlpha } from '../../src/engine/ui/Theme.ts';

/** Every source file as text, keyed by its path ('/src/...'). */
const SOURCES = import.meta.glob<string>('/src/**/*.ts', { query: '?raw', import: 'default', eager: true });

const THEME_FILE = '/src/engine/ui/Theme.ts';

/** Interface code: colours must come from the Theme. World art (hulls, crew, beams) may keep its own. */
const UI_PATHS = ['/src/game/ui/', '/src/game/scenes/', '/src/engine/ui/', '/src/engine/Renderer.ts', '/src/game/systems/TutorialSystem.ts'];

const COLOUR_LITERAL = /['"`](#[0-9a-fA-F]{3,8}|rgba?\()/;
const FONT_LITERAL   = /['"`](bold |normal |\d{3} )?\d+px [a-zA-Z'"]/;

function offendingLines(pattern: RegExp, files: Array<[string, string]>): string[] {
  const hits: string[] = [];
  for (const [path, text] of files) {
    text.split('\n').forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, '');
      if (pattern.test(code)) hits.push(`${path}:${i + 1}: ${line.trim()}`);
    });
  }
  return hits;
}

describe('Theme tokens (P3-1)', () => {
  it('builds canvas font strings from the type scale', () => {
    expect(font('sm')).toBe(`400 ${FONT_SIZE.sm}px 'Barlow', 'Segoe UI', system-ui, sans-serif`);
    expect(font('lg', 'bold')).toMatch(/^700 20px /);
  });

  it('derives translucent colours from hex tokens', () => {
    expect(withAlpha('#ff4d4d', 0.5)).toBe('rgba(255,77,77,0.5)');
    expect(withAlpha(COLOR.scrim, 0.5)).toBe(COLOR.scrim); // not a hex token: unchanged
  });

  it('no source file outside the Theme hard-codes a font', () => {
    const files = Object.entries(SOURCES).filter(([path]) => path !== THEME_FILE);
    expect(files.length).toBeGreaterThan(50);
    expect(offendingLines(FONT_LITERAL, files)).toEqual([]);
  });

  it('interface code takes its colours from the Theme', () => {
    const files = Object.entries(SOURCES)
      .filter(([path]) => path !== THEME_FILE && UI_PATHS.some((p) => path.startsWith(p)));
    expect(files.length).toBeGreaterThan(20);
    expect(offendingLines(COLOUR_LITERAL, files)).toEqual([]);
  });
});
