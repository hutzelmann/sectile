import { describe, expect, it } from 'vitest';
import { chooseFile, hashToLabel, labelToHash } from '../../src/core/fileparam.js';

describe('file parameter of the standalone page', () => {
  it('defaults to deck.pdf', () => {
    expect(chooseFile(null)).toEqual({ ok: true, file: 'deck.pdf' });
    expect(chooseFile('')).toEqual({ ok: true, file: 'deck.pdf' });
  });

  it('accepts a plain PDF name (scenario: Second deck in the folder)', () => {
    expect(chooseFile('handout.pdf')).toEqual({ ok: true, file: 'handout.pdf' });
    expect(chooseFile('Week 3 - Slides.PDF')).toEqual({ ok: true, file: 'Week 3 - Slides.PDF' });
  });

  it.each([
    'https://example.org/x.pdf', '//example.org/x.pdf', '../secret.pdf', 'sub/deck.pdf', 'sub\\deck.pdf',
    'javascript:alert(1).pdf', 'data:application/pdf;base64,AAAA.pdf', 'deck.pdf?x=1', 'deck.pdf#x', '%2e%2e%2fx.pdf',
    '.hidden.pdf', 'notes.txt', 'deck', '.pdf',
  ])('refuses %s (scenarios: Remote address refused, Path refused)', (value) => {
    expect(chooseFile(value).ok).toBe(false);
  });
});

describe('deep links', () => {
  it('writes and reads a page label', () => {
    expect(labelToHash('2:14')).toBe('#p=2:14');
    expect(hashToLabel('#p=2:14')).toBe('2:14');
    expect(hashToLabel(labelToHash('A 1/b'))).toBe('A 1/b');
  });

  it('ignores other fragments', () => {
    expect(hashToLabel('')).toBeNull();
    expect(hashToLabel('#section')).toBeNull();
    expect(hashToLabel('#p=')).toBeNull();
    expect(hashToLabel('#p=%E0%A4%A')).toBeNull();
  });
});
