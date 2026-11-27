import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePaperHints, resolveVariant } from '../extension/src/amazon-page';
import { displayedUsageEvents, isUsageEvent } from '../extension/src/usage';

const baseAsin = 'B00ECO1001';
const secondAsin = 'B00ECO1002';
const thirdAsin = 'B00ECO1003';

test('the extension follows selected swatches and never treats a removed selection as a change', () => {
  const initial = resolveVariant(null, { pathAsin: baseAsin, selectedAsin: baseAsin });
  const hover = resolveVariant(initial, { pathAsin: baseAsin, selectedAsin: baseAsin });
  assert.equal(hover.asin, baseAsin);

  const selection = resolveVariant(hover, { pathAsin: baseAsin, selectedAsin: secondAsin });
  assert.equal(selection.asin, secondAsin);
  assert.equal(resolveVariant(selection, { pathAsin: baseAsin, selectedAsin: null }).asin, secondAsin);
});

test('a new URL outranks the previous selected swatch while Amazon updates the page', () => {
  const initial = resolveVariant(null, { pathAsin: baseAsin, selectedAsin: baseAsin });
  const updatedPath = resolveVariant(initial, { pathAsin: secondAsin, selectedAsin: baseAsin });
  assert.equal(updatedPath.asin, secondAsin);

  const removed = resolveVariant(updatedPath, { pathAsin: secondAsin, selectedAsin: null });
  const restored = resolveVariant(removed, { pathAsin: secondAsin, selectedAsin: baseAsin });
  assert.equal(restored.asin, secondAsin);

  const freshSelection = resolveVariant(restored, { pathAsin: secondAsin, selectedAsin: thirdAsin });
  assert.equal(freshSelection.asin, thirdAsin);
});

test('paper hints pass verified pack counts and leave ambiguous ream quantities unknown', () => {
  const title = 'White Copy Paper, 8.5 x 11, 20 lb, 92 Brightness, 500 Sheets, Pack of 5';
  assert.deepEqual(parsePaperHints(title, new Map()), { category: 'copy-paper' });
  assert.deepEqual(parsePaperHints(title, new Map([['sheet count', '2,500']])), {
    category: 'copy-paper',
    specs: { size: 'letter', weightLb: 20, brightness: 92, sheetCount: 2500 },
  });
  assert.deepEqual(parsePaperHints('White Copy Paper, Letter, 20 lb, 92 Bright, 5-Ream Case, 500 Sheets', new Map()), {
    category: 'copy-paper',
  });
  assert.deepEqual(parsePaperHints('A4 White Copy Paper, 20 lb, 92 Bright, 500 Sheets', new Map()), { category: 'other' });
  assert.deepEqual(parsePaperHints('White Glossy Photo Paper, Letter', new Map()), { category: 'other' });
  assert.equal(parsePaperHints('Box of white envelopes', new Map()), undefined);
});

test('extension usage events distinguish recognized pilot displays from other lookups', () => {
  assert.deepEqual(displayedUsageEvents({ state: 'rated', recommendations: [] }), ['pilot-session', 'rated-pilot-session']);
  assert.deepEqual(displayedUsageEvents({ state: 'insufficient-evidence', recommendations: [] }), ['pilot-session']);
  assert.deepEqual(displayedUsageEvents({ state: 'unrecognized', recommendations: [] }), []);
  assert.equal(isUsageEvent('recommendation-click'), true);
  assert.equal(isUsageEvent({ asin: baseAsin }), false);
});
