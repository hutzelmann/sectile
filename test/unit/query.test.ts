import { describe, expect, it } from 'vitest';
import { isEmptyQuery, parseQuery } from '../../src/core/query.js';
import { buildModel, type RawDocument } from '../../src/core/model.js';
import { SearchIndex } from '../../src/core/search.js';

const words = (query: string) => {
  const parsed = parseQuery(query);
  return {
    groups: parsed.groups.map((group) => group.map((t) => (t.phrase ? `"${t.text}"` : t.text))),
    excluded: parsed.excluded.map((t) => (t.phrase ? `"${t.text}"` : t.text)),
  };
};

describe('search syntax', () => {
  it('reads words as all required', () => {
    expect(words('anchor tree')).toEqual({ groups: [['anchor'], ['tree']], excluded: [] });
  });

  it('joins the terms around OR and |', () => {
    expect(words('trawl OR anchor tree')).toEqual({ groups: [['trawl', 'anchor'], ['tree']], excluded: [] });
    expect(words('a | b | c d')).toEqual({ groups: [['a', 'b', 'c'], ['d']], excluded: [] });
    expect(words('a|b')).toEqual({ groups: [['a|b']], excluded: [] }); // needs spaces, like OR
  });

  it('treats a lower-case or as a word, and ignores a stray OR', () => {
    expect(words('this or that').groups).toEqual([['this'], ['or'], ['that']]);
    expect(words('OR a OR OR b OR')).toEqual({ groups: [['a', 'b']], excluded: [] });
  });

  it('reads -word and -"phrase" as exclusions', () => {
    expect(words('tree -exam -"old version"')).toEqual({ groups: [['tree']], excluded: ['exam', '"old version"'] });
    expect(words('-exam')).toEqual({ groups: [], excluded: ['exam'] });
    expect(words('a - b').groups).toEqual([['a'], ['b']]); // a lone minus means nothing
    expect(words('fair-tide').groups).toEqual([['fair-tide']]); // a minus inside a word stays
  });

  it('reads quoted phrases, also with a missing closing quote', () => {
    expect(words('"anchor tree" swell').groups).toEqual([['"anchor tree"'], ['swell']]);
    expect(words('"anchor   tree').groups).toEqual([['"anchor tree"']]);
    expect(words('"a b" OR "c d"').groups).toEqual([['"a b"', '"c d"']]);
    expect(words('""').groups).toEqual([]);
  });

  it('knows an empty query', () => {
    for (const query of ['', '   ', 'OR', '|', '-', '""']) expect(isEmptyQuery(parseQuery(query))).toBe(true);
    expect(isEmptyQuery(parseQuery('-x'))).toBe(false);
  });
});

describe('searching with the syntax', () => {
  const doc: RawDocument = { numPages: 6, labels: ['1', '2', '3', '4', '5', '6'], outline: [], title: null };
  const model = buildModel(doc);
  const index = new SearchIndex(model);
  const texts = [
    'Anchor trees model trawls',
    'SWELL finds trawls per element',
    'An anchor on the tree of trust',
    'Exam questions about anchor trees',
    'Keelboat tickets',
    'Fair-tide defaults and treehouse rules',
  ];
  texts.forEach((text, i) => index.setFrameText(i, text));
  const hits = (query: string) => [...(index.query(query) ?? [])].sort().map((i) => i + 1);

  it('requires every word', () => {
    expect(hits('anchor trawls')).toEqual([1]);
  });

  it('accepts one of several with OR (scenario: One of several words)', () => {
    expect(hits('keelboat OR swell')).toEqual([2, 5]);
    expect(hits('keelboat | swell | exam')).toEqual([2, 4, 5]);
    expect(hits('trawls OR keelboat anchor')).toEqual([1]);
  });

  it('leaves out slides with an excluded word (scenario: Leaving slides out)', () => {
    expect(hits('anchor')).toEqual([1, 3, 4]);
    expect(hits('anchor -exam')).toEqual([1, 3]);
    expect(hits('-anchor')).toEqual([2, 5, 6]);
    expect(hits('-anchor -keelboat -swell')).toEqual([6]);
  });

  it('does not exclude by a mere look-alike', () => {
    // "tickets" tolerates a typo when searched for, but "-tickats" excludes nothing.
    expect(hits('tickats')).toEqual([5]);
    expect(hits('keelboat -tickats')).toEqual([5]);
  });

  it('matches a phrase only side by side and in order (scenario: Exact phrase)', () => {
    expect(hits('anchor tree')).toEqual([1, 3, 4]);
    expect(hits('"anchor trees"')).toEqual([1, 4]);
    expect(hits('"trees anchor"')).toEqual([]);
    expect(hits('"anchor tree"')).toEqual([]); // exact: no word beginnings in a phrase
    expect(hits('"fair tide"')).toEqual([6]); // punctuation between the words does not matter
    expect(hits('anchor -"anchor trees"')).toEqual([3]);
  });

  it('gives no filter for an empty query and an empty set for no match', () => {
    expect(index.query('  OR  ')).toBeNull();
    expect(hits('zzzz OR qqqq')).toEqual([]);
  });
});
