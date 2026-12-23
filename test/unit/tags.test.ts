import { describe, expect, it } from 'vitest';
import { oklchToHex, parseTagRecord, TAG_DARK, TAG_LIGHT, tagColor } from '../../src/core/tags.js';
import { tagPropertyName, tagStyle } from '../../src/viewer/tagstyle.js';
import { buildModel, findFrameByLabel, type DocumentModel } from '../../src/core/model.js';
import { rawFixture } from './helpers.js';

describe('reading the tag record', () => {
  it('reads SectileTags from the document information', async () => {
    const raw = await rawFixture('tags.pdf');
    expect(typeof raw.tagRecord).toBe('string');
    const record = JSON.parse(raw.tagRecord!);
    expect(record.version).toBe(1);
    expect(record.pages['1:03']).toEqual(['task', 'exam']);
    // Written as Ü in ASCII, read back as the letter.
    expect(record.tags.homework.description).toBe('Übung for at home');
  });

  it('has no record in a deck without one', async () => {
    expect((await rawFixture('deck.pdf')).tagRecord).toBeNull();
  });
});

describe('parsing the tag record', () => {
  const record = (value: unknown) => JSON.stringify(value);
  const exam = { label: 'Exam', axis: 'task', description: 'A task from a past exam', badge: false, internal: false };

  it('lists tags in record order and the tags of each label', () => {
    const parsed = parseTagRecord(record({
      version: 1,
      tags: { task: { label: 'Task', axis: 'task' }, exam },
      pages: { '7:23': ['exam', 'task'], '7:24': ['task'] },
    }))!;
    expect(parsed.tags).toEqual([
      { key: 'task', label: 'Task', axis: 'task', description: null },
      { key: 'exam', label: 'Exam', axis: 'task', description: 'A task from a past exam' },
    ]);
    // In the order of the tags, not as written on the page.
    expect(parsed.byLabel.get('7:23')).toEqual(['task', 'exam']);
  });

  it('ignores a record that is cut off, of another version or no object', () => {
    expect(parseTagRecord('{"version": 1, "tags": ')).toBeNull();
    expect(parseTagRecord(record({ version: 2, tags: { exam }, pages: { '1': ['exam'] } }))).toBeNull();
    expect(parseTagRecord(record([1, 2]))).toBeNull();
    expect(parseTagRecord(record('exam'))).toBeNull();
    expect(parseTagRecord(null)).toBeNull();
    expect(parseTagRecord(undefined)).toBeNull();
  });

  it('skips entries of the wrong shape and keeps the rest', () => {
    const parsed = parseTagRecord(record({
      version: 1,
      tags: { exam, odd: 'no object' },
      pages: { '1:03': ['exam', 7, ''], '1:05': 'exam', '1:06': ['odd'] },
    }))!;
    expect(parsed.byLabel.get('1:03')).toEqual(['exam']);
    expect(parsed.byLabel.has('1:05')).toBe(false);
    // A declaration that is no object still declares the key, labelled by itself.
    expect(parsed.tags.find((tag) => tag.key === 'odd')).toEqual({ key: 'odd', label: 'odd', axis: null, description: null });
  });

  it('lists an undeclared tag last, labelled by its key', () => {
    const parsed = parseTagRecord(record({ version: 1, tags: { exam }, pages: { '2:06': ['draft'], '1:03': ['exam'] } }))!;
    expect(parsed.tags.map((tag) => tag.key)).toEqual(['exam', 'draft']);
    expect(parsed.tags[1]).toEqual({ key: 'draft', label: 'draft', axis: null, description: null });
  });

  it('drops declared tags no page uses, and counts a tag once per page', () => {
    const parsed = parseTagRecord(record({
      version: 1, tags: { exam, unused: { label: 'Unused' } }, pages: { '1:03': ['exam', 'Exam'] },
    }))!;
    expect(parsed.tags.map((tag) => tag.key)).toEqual(['exam']);
    expect(parsed.byLabel.get('1:03')).toEqual(['exam']);
  });

  it('works without pages or tags', () => {
    expect(parseTagRecord(record({ version: 1 }))).toEqual({ tags: [], byLabel: new Map() });
  });
});

describe('tags in the model', () => {
  const keysOf = (model: DocumentModel, label: string) => findFrameByLabel(model, label)!.tags;

  it('lists the deck tags and gives each frame its own (scenario: Tagged deck)', async () => {
    const model = buildModel(await rawFixture('tags.pdf'));
    expect(model.tags.map((tag) => [tag.key, tag.label, tag.axis])).toEqual([
      ['task', 'Task', 'task'], ['exam', 'Exam', 'task'], ['homework', 'Homework', 'task'],
      ['example', 'Example', 'role'], ['grapnel', 'Grapnel', 'tool'],
    ]);
    expect(keysOf(model, '1:03')).toEqual(['task', 'exam']);
    expect(keysOf(model, '1:13')).toEqual(['task', 'exam', 'example']);
    expect(keysOf(model, '2:07')).toEqual([]);
  });

  it('tags a frame once, whatever its steps (scenario: Overlay steps)', async () => {
    const model = buildModel(await rawFixture('tags.pdf'));
    const frame = findFrameByLabel(model, '1:03')!;
    expect(frame.pages).toHaveLength(3);
    expect(model.frames.filter((f) => f.label === '1:03')).toHaveLength(1);
    expect(frame.tags).toEqual(['task', 'exam']);
  });

  it('keeps undeclared tags, ignores labels without a frame and bad entries', async () => {
    const model = buildModel(await rawFixture('tags-odd.pdf'));
    // exam only on 1:03 (9:99 names no frame, 1:05 is no list); draft undeclared; unused dropped.
    expect(model.tags.map((tag) => tag.key)).toEqual(['exam', 'draft']);
    expect(model.tags[1]).toEqual({ key: 'draft', label: 'draft', axis: null, description: null });
    expect(keysOf(model, '2:06')).toEqual(['draft']);
    expect(keysOf(model, '1:03')).toEqual(['exam']);
    expect(keysOf(model, '1:05')).toEqual([]);
  });

  it('ignores labels that name no frame (scenario: Label without a frame)', () => {
    const raw = {
      numPages: 2, labels: ['1', '2'], outline: [], title: null,
      tagRecord: JSON.stringify({ version: 1, tags: { exam: { label: 'Exam' } }, pages: { '9:99': ['exam'] } }),
    };
    const model = buildModel(raw);
    expect(model.tags).toEqual([]);
    expect(model.frames.every((frame) => frame.tags.length === 0)).toBe(true);
  });

  it('has no tags without a record, and is otherwise the same (scenario: Deck without tags)', async () => {
    const plain = buildModel(await rawFixture('deck.pdf'));
    const tagged = buildModel(await rawFixture('tags.pdf'));
    expect(plain.tags).toEqual([]);
    expect(plain.frames.every((frame) => frame.tags.length === 0)).toBe(true);
    const shape = (model: DocumentModel) => ({
      frames: model.frames.map((f) => [f.label, f.title, f.pages, f.heading?.id ?? null]),
      headings: model.headings.map((h) => [h.title, h.rank, h.frameIndex]),
    });
    expect(shape(tagged)).toEqual(shape(plain));
  });

  it('ignores broken records (scenario: Broken record)', async () => {
    for (const name of ['tags-broken.pdf', 'tags-v2.pdf']) {
      const model = buildModel(await rawFixture(name));
      expect(model.tags).toEqual([]);
      expect(model.frames.every((frame) => frame.tags.length === 0)).toBe(true);
    }
  });
});

describe('a colour per tag', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  // The viewer's plain surfaces (theme.ts): canvas, bar, card and caption; oklch(0.935 0.004 250) is the light canvas.
  const lightSurfaces = [oklchToHex(0.935, 0.004, 250), '#fbfbfc', '#ffffff', '#eceff3'];
  const darkSurfaces = ['#0b0c0f', '#17191d', '#1e2126', '#2a2e35'];

  it('follows from the key alone (scenario: Same key, same colour)', () => {
    expect(tagColor('exam')).toEqual(tagColor('exam'));
    expect(tagColor('exam').light).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('differs between the fixture keys (scenario: Different keys)', () => {
    const keys = ['task', 'exam', 'homework', 'example', 'grapnel'];
    expect(new Set(keys.map((key) => tagColor(key).light)).size).toBe(keys.length);
    expect(new Set(keys.map((key) => tagColor(key).dark)).size).toBe(keys.length);
    // Tags a course is likely to use lie at least 38 degrees apart.
    const likely = ['task', 'exam', 'homework', 'example', 'grapnel', 'core', 'extra', 'tool'].map((key) => tagColor(key).hue);
    for (const [i, a] of likely.entries()) {
      for (const b of likely.slice(i + 1)) expect(Math.min(Math.abs(a - b), 360 - Math.abs(a - b))).toBeGreaterThanOrEqual(38);
    }
  });

  it('reaches 3:1 against every plain surface, for every hue (scenario: Dark appearance)', () => {
    for (let hue = 0; hue < 360; hue++) {
      for (const tier of [0, 1] as const) {
        const light = oklchToHex(TAG_LIGHT.l[tier], TAG_LIGHT.c, hue);
        const dark = oklchToHex(TAG_DARK.l[tier], TAG_DARK.c, hue);
        for (const surface of lightSurfaces) expect(contrast(light, surface), `${hue}/${tier} on ${surface}`).toBeGreaterThanOrEqual(3);
        for (const surface of darkSurfaces) expect(contrast(dark, surface), `${hue}/${tier} on ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('converts OKLCH as CSS does', () => {
    expect(oklchToHex(1, 0, 0)).toBe('#ffffff');
    expect(oklchToHex(0, 0, 0)).toBe('#000000');
    // oklch(0.628 0.2577 29.23) is sRGB red.
    expect(oklchToHex(0.62796, 0.25768, 29.2339)).toBe('#ff0000');
  });
});

describe('the colour of a tag in the viewer', () => {
  it('lets the host page override a tag by its key', () => {
    const { light, dark } = tagColor('exam');
    expect(tagStyle('exam')).toBe(`--_tag:var(--sectile-tag-exam, light-dark(${light}, ${dark}))`);
    expect(tagPropertyName('think-pair-share')).toBe('--sectile-tag-think-pair-share');
    expect(tagPropertyName('a b/c')).toBe('--sectile-tag-a_b_c');
  });
});
