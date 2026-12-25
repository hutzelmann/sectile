import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck, Extension, Target, ViewerContext } from '../../src/viewer/extension.js';
import { ExtensionHost } from '../../src/viewer/host.js';

const target = {} as Target;
const host = () => new ExtensionHost((_, kept) => ({ kept }) as ViewerContext);
const coloured = (id: string): Extension => ({ id, mapColour: () => id });

class Sheet {
  text = '';
  replaceSync(text: string): void {
    this.text = text;
  }
}

describe('extension host', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('asks in the order of installation, each once', () => {
    const extensions = host();
    const a = coloured('a');
    for (const extension of [a, coloured('b'), a]) extensions.use(extension);
    expect(extensions.mapColours(target)).toEqual(['a', 'b']);
  });

  it('keeps an extension that installs another ahead of it', () => {
    const extensions = host();
    extensions.use({ id: 'outer', mapColour: () => 'outer', setup: () => extensions.use(coloured('inner')) });
    expect(extensions.mapColours(target)).toEqual(['outer', 'inner']);
  });

  it('collects what extensions cannot give, in order; a throwing one gives nothing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const extensions = host();
    const lacks = (id: string): Extension => ({ id, missing: () => [{ name: id, why: 'why' }] });
    extensions.use(lacks('a'));
    extensions.use({ id: 'broken', missing: () => { throw new Error('no'); } });
    extensions.use({ id: 'silent', missing: () => [] });
    extensions.use(lacks('b'));
    expect(extensions.missing({} as Deck).map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('calls what setup returned when an extension is removed', () => {
    const extensions = host();
    const dispose = vi.fn();
    const extension = { id: 'a', setup: () => dispose, mapColour: () => 'a' };
    extensions.use(extension);
    extensions.remove(extension);
    extensions.remove(extension);
    expect(dispose).toHaveBeenCalledOnce();
    expect(extensions.list).toEqual([]);
    expect(extensions.mapColours(target)).toEqual([]);
  });

  it('tells an extension installed late of the deck that is there', () => {
    const extensions = host();
    const deck = {} as Deck;
    extensions.document(deck, null);
    const document = vi.fn();
    extensions.use({ id: 'late', document });
    expect(document).toHaveBeenCalledWith(deck, null);
  });

  it('takes what throws as no contribution and reports it once', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fail = () => {
      throw new Error('no');
    };
    const extensions = host();
    extensions.use({ id: 'bad', setup: fail, decorate: fail, filter: fail, key: fail, lightbox: { picture: fail } });
    extensions.use({ id: 'good', decorate: () => ({ class: 'x' }), key: () => true });
    expect(extensions.decorate(target)).toEqual([{ class: 'x' }]);
    expect(extensions.filters()).toEqual([]);
    expect(extensions.key({} as KeyboardEvent, 'grid')).toBe(true);
    expect(extensions.lightboxParts()[0].picture!({ frame: 0, step: 0 })).toBeNull();
    expect(error).toHaveBeenCalledOnce();
  });

  it('shows a section only while it has something', () => {
    const extensions = host();
    let present = false;
    const bar = { label: 'A', icon: 'flag', present: () => present, render: () => {} };
    extensions.use({ id: 'a', bar });
    expect(extensions.sections()).toEqual([]);
    present = true;
    expect(extensions.sections().map(({ ext }) => ext.id)).toEqual(['a']);
  });

  it('makes one sheet per distinct style text', () => {
    vi.stubGlobal('CSSStyleSheet', Sheet);
    const one = host();
    const other = host();
    one.use({ id: 'a', styles: '.a {}' });
    one.use({ id: 'b', styles: '.a {}' });
    other.use({ id: 'c', styles: '.a {}' });
    expect(one.styleSheets()).toHaveLength(1);
    expect(other.styleSheets()[0]).toBe(one.styleSheets()[0]);
  });

  it('reads a colour of the theme as the colour in use', () => {
    const extensions = host();
    extensions.use(coloured('var(--sectile-tone-info)'));
    extensions.use(coloured('var(--sectile-card-border) var(--sectile-font)'));
    expect(extensions.mapColours(target)).toEqual(['var(--_tone-info)', 'var(--_card-border) var(--sectile-font)']);
  });

  it('keeps values under the id, and does without storage', () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
    let kept!: ViewerContext['kept'];
    host().use({ id: 'a', setup: (viewer) => { kept = viewer.kept; } });
    kept.set('k', 'v');
    expect([...stored]).toEqual([['sectile.a.k', 'v']]);
    kept.set('k', null);
    expect(kept.get('k')).toBeNull();
    vi.stubGlobal('localStorage', undefined);
    expect(() => kept.set('k', 'v')).not.toThrow();
    expect(kept.get('k')).toBeNull();
  });
});
