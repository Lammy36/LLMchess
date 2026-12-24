import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DEFAULT_PREFERENCES, loadPreferences } from './storage.ts';

test('loadPreferences blocks chessComUiEnabled without explicit user consent and validates pieceSet', () => {
  const originalWindow = globalThis.window;
  const mockStorage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (k: string) => mockStorage.get(k) ?? null,
        setItem: (k: string, v: string) => void mockStorage.set(k, v),
      },
    },
  });

  try {
    assert.equal(DEFAULT_PREFERENCES.pieceSet, 'maestro');

    // Missing consent must keep chessComUiEnabled false even if enabled flag was tampered with
    mockStorage.set(
      'gambit_arena_prefs_v1',
      JSON.stringify({ ...DEFAULT_PREFERENCES, chessComUiEnabled: true, chessComUiConsentAccepted: false })
    );
    const unconsented = loadPreferences();
    assert.equal(unconsented.chessComUiConsentAccepted, false);
    assert.equal(unconsented.chessComUiEnabled, false);

    // Accepted consent allows chessComUiEnabled true and persists chosen pieceSet
    for (const set of ['maestro', 'cburnett', 'chessnut', 'merida', 'staunty'] as const) {
      mockStorage.set(
        'gambit_arena_prefs_v1',
        JSON.stringify({ ...DEFAULT_PREFERENCES, chessComUiEnabled: true, chessComUiConsentAccepted: true, pieceSet: set })
      );
      const consented = loadPreferences();
      assert.equal(consented.chessComUiConsentAccepted, true);
      assert.equal(consented.chessComUiEnabled, true);
      assert.equal(consented.pieceSet, set);
    }
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
  }
});

test('all 60 official Lichess SVG chess piece assets exist on disk', () => {
  const sets = ['maestro', 'cburnett', 'chessnut', 'merida', 'staunty'];
  const pieces = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK'];
  for (const set of sets) {
    for (const piece of pieces) {
      const svgPath = path.resolve(process.cwd(), 'public/pieces', set, `${piece}.svg`);
      assert.equal(fs.existsSync(svgPath), true, `Missing SVG: ${svgPath}`);
      const content = fs.readFileSync(svgPath, 'utf8');
      assert.equal(content.includes('<svg'), true, `Invalid SVG content: ${svgPath}`);
    }
  }
});

