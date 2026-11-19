import { describe, expect, it } from 'vitest';
import { LinkGraph } from '../../src/core/links.js';
import { buildModel, findFrameByLabel } from '../../src/core/model.js';
import { extractPageLinks, type PdfLinkSource } from '../../src/pdf/links.js';
import { openFixture, rawFixture } from './helpers.js';

const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

describe('link graph', () => {
  const graph = new LinkGraph();
  // 0 -> 1, 0 -> 2, 3 -> 2, 2 -> 0
  for (const [a, b] of [[0, 1], [0, 2], [3, 2], [2, 0]]) graph.add(a, b);

  it('keeps each link once and no link of a slide to itself', () => {
    expect(graph.add(0, 1)).toBe(false);
    expect(graph.add(4, 4)).toBe(false);
    expect(graph.size).toBe(4);
    expect(graph.targets(0)).toEqual([1, 2]);
    expect(graph.sources(2)).toEqual([0, 3]);
    expect(graph.targets(9)).toEqual([]);
  });

  it('tells where a slide links to and where it is linked from (scenario: Relations of one slide)', () => {
    const { to, from, arcs } = graph.related(new Set([2]));
    expect(sorted(to)).toEqual([0]);
    expect(sorted(from)).toEqual([0, 3]);
    expect(arcs).toEqual(expect.arrayContaining([
      { from: 2, to: 0, outgoing: true }, { from: 0, to: 2, outgoing: false }, { from: 3, to: 2, outgoing: false },
    ]));
    expect(arcs).toHaveLength(3);
  });

  it('leaves out links inside a selection of several slides (scenario: Several slides selected)', () => {
    const { to, from } = graph.related(new Set([0, 2]));
    expect(sorted(to)).toEqual([1]);
    expect(sorted(from)).toEqual([3]);
    expect(graph.related(new Set()).arcs).toEqual([]);
  });
});

describe('links read from a PDF', () => {
  it('finds the slide a link leads to and skips web links', async () => {
    const model = buildModel(await rawFixture('deck.pdf'));
    const doc = (await openFixture('deck.pdf')) as unknown as PdfLinkSource & { loadingTask: { destroy(): Promise<void> } };
    try {
      const graph = new LinkGraph();
      const cache = new Map<string, number | null>();
      for (const frame of model.frames) {
        for (const page of frame.pages) {
          for (const target of await extractPageLinks(doc, page, cache)) graph.add(frame.index, model.frameOfPage[target]);
        }
      }
      const index = (label: string) => findFrameByLabel(model, label)!.index;
      const labels = (frames: number[]) => frames.map((i) => model.frames[i].label);
      // The fixture: 1:02 -> 3:01 (and a web link), 2:02 -> 0:02 and 3:01, 0:06 -> 2:02, 3:02 -> 2:02.
      expect(graph.size).toBe(5);
      expect(labels(graph.targets(index('1:02')))).toEqual(['3:01']);
      expect(labels(graph.targets(index('2:02')))).toEqual(['0:02', '3:01']);
      expect(labels(graph.sources(index('2:02')))).toEqual(['0:06', '3:02']);
      expect(labels(graph.sources(index('3:01')))).toEqual(['1:02', '2:02']);
    } finally {
      await doc.loadingTask.destroy();
    }
  });
});
