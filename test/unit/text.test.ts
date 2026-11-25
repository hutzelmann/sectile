import { describe, expect, it } from 'vitest';
import { buildModel } from '../../src/core/model.js';
import { combineFrameText, extractFrameText, extractPageText } from '../../src/pdf/text.js';
import { openFixture, rawFixture } from './helpers.js';

describe('frame text', () => {
  it('puts the built slide first and adds only the words of earlier steps it lacks', () => {
    expect(combineFrameText([])).toBe('');
    expect(combineFrameText(['only'])).toBe('only');
    expect(combineFrameText(['a b', 'a b c', 'x a b c d'])).toBe('x a b c d');
    expect(combineFrameText(['a gone', 'a b'])).toBe('a b gone');
  });

  it('gives from page texts what reading the frame gives', async () => {
    const model = buildModel(await rawFixture('deck.pdf'));
    const doc = await openFixture('deck.pdf');
    try {
      for (const frame of model.frames.filter((each) => each.pages.length > 1)) {
        const texts: string[] = [];
        for (const page of frame.pages) texts.push(await extractPageText(doc, page));
        expect(combineFrameText(texts)).toBe(await extractFrameText(doc, frame.pages));
      }
    } finally {
      await doc.loadingTask.destroy();
    }
  });
});
