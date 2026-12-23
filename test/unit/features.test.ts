import { describe, expect, it } from 'vitest';
import { NEEDS, missingNeeds, pdfFacts } from '../../src/core/features.js';
import { buildModel } from '../../src/core/model.js';
import { rawFixture } from './helpers.js';

async function factsOf(name: string) {
  const raw = await rawFixture(name);
  return pdfFacts(raw, buildModel(raw));
}

describe('what a PDF gives', () => {
  it('counts bookmarks on one level as no headings', async () => {
    expect(await factsOf('pptx.pdf')).toEqual({
      pages: 12, slides: 12, bookmarks: 12, levels: 1, leaves: 12, headings: 0, chapters: 0, labels: 'none', linked: null, tags: 0,
    });
  });

  it('finds nothing in a PDF without anything', async () => {
    expect(await factsOf('plain.pdf')).toMatchObject({ bookmarks: 0, levels: 0, leaves: 0, headings: 0, labels: 'none' });
  });

  it('counts levels and chapters', async () => {
    expect(await factsOf('marp.pdf')).toMatchObject({ bookmarks: 13, levels: 2, leaves: 10, headings: 3, chapters: 3 });
  });

  it('tells labels with steps from none', async () => {
    const facts = await factsOf('deck.pdf');
    expect(facts.labels).toBe('steps');
    expect(facts.slides).toBeLessThan(facts.pages);
  });

  it('counts tags', async () => {
    expect((await factsOf('tags.pdf')).tags).toBeGreaterThan(0);
  });

  it('reads the flat deck', async () => {
    expect(await factsOf('flat-deck.pdf')).toMatchObject({ pages: 36, slides: 36, bookmarks: 36, levels: 1, headings: 0, labels: 'none' });
  });

  it('passes on the slides with links', async () => {
    const raw = await rawFixture('plain.pdf');
    expect(pdfFacts(raw, buildModel(raw), 3).linked).toBe(3);
  });

  it('takes labels of the wrong number for none', async () => {
    const raw = { ...await rawFixture('plain.pdf'), labels: ['a'] };
    expect(pdfFacts(raw, buildModel(raw)).labels).toBe('none');
  });
});

describe('what a PDF lacks', () => {
  const needsOf = async (name: string) => missingNeeds(await factsOf(name));

  it('lacks sections, steps and tags with one bookmark per page', async () => {
    expect(await needsOf('pptx.pdf')).toEqual(['sections', 'steps', 'tags']);
  });

  it('has sections with bookmarks on two levels', async () => {
    expect(await needsOf('marp.pdf')).not.toContain('sections');
  });

  it('has sections with few bookmarks on one level', async () => {
    expect(await needsOf('article.pdf')).not.toContain('sections');
  });

  it('names links only once they are counted', async () => {
    const facts = await factsOf('plain.pdf');
    expect(missingNeeds({ ...facts, linked: null })).not.toContain('links');
    expect(missingNeeds({ ...facts, linked: 0 })).toEqual(['sections', 'steps', 'links', 'tags']);
    expect(missingNeeds({ ...facts, linked: 2 })).not.toContain('links');
  });

  it('has words for every need', () => {
    expect(NEEDS.sections).toEqual({
      name: 'Sections',
      gives: 'a table of contents, a colour for each chapter, sections that fold, numbers per chapter',
      holds: 'Sections are bookmarks in the PDF that have bookmarks below them.',
    });
    expect(Object.values(NEEDS).map((need) => need.name)).toEqual(['Sections', 'Steps', 'Links between slides', 'Tags']);
  });
});
