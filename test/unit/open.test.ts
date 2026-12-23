import { describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openSources, type Opener } from '../../src/pdf/open.js';

/** PDF.js standing in: every document opens or fails when the test says so. */
function fake() {
  const pending = new Map<string, { open: () => void; fail: () => void }>();
  const destroyed: string[] = [];
  const worker = { destroy: vi.fn(() => destroyed.push('worker')) };
  let running = 0;
  let most = 0;
  const opener: Opener = {
    createWorker: () => worker,
    getDocument: (params) => {
      const { url, worker: given } = params as { url: string; worker: unknown };
      expect(given).toBe(worker);
      most = Math.max(most, ++running);
      const promise = new Promise<PDFDocumentProxy>((resolve, reject) => {
        pending.set(url, {
          open: () => { running--; resolve({ url } as unknown as PDFDocumentProxy); },
          fail: () => { running--; reject(new Error(url)); },
        });
      });
      return { promise, destroy: async () => { destroyed.push(url); pending.get(url)?.fail(); } };
    },
  };
  return { opener, pending, destroyed, most: () => most };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

describe('opening the PDFs of a deck', () => {
  it('keeps the order, runs four at a time and says how many are open', async () => {
    const { opener, pending, most } = fake();
    const progress: string[] = [];
    const opening = openSources(names, (url) => ({ url }), (open, total) => progress.push(`${open}/${total}`), opener);
    expect([...pending.keys()]).toEqual(['a', 'b', 'c', 'd']);
    // The last asked opens first.
    for (let done = 0; done < names.length; done++) {
      const [name, each] = [...pending].at(-1)!;
      pending.delete(name);
      each.open();
      await tick();
    }
    const { docs, failed } = await opening.promise;
    expect(docs.map((doc) => (doc as unknown as { url: string }).url)).toEqual(names);
    expect(failed).toEqual([]);
    expect(most()).toBe(4);
    expect(progress).toEqual(['1/7', '2/7', '3/7', '4/7', '5/7', '6/7', '7/7']);
  });

  it('goes on after one that fails', async () => {
    const { opener, pending } = fake();
    const opening = openSources(['a', 'b', 'c'], (url) => ({ url }), undefined, opener);
    pending.get('a')!.open();
    pending.get('b')!.fail();
    pending.get('c')!.open();
    const { docs, failed } = await opening.promise;
    expect(docs.map(Boolean)).toEqual([true, false, true]);
    expect(failed.map(({ index, error }) => [index, (error as Error).message])).toEqual([[1, 'b']]);
  });

  it('ends every document and then the worker, and starts no more', async () => {
    const { opener, pending, destroyed } = fake();
    const opening = openSources(names, (url) => ({ url }), undefined, opener);
    await opening.destroy();
    await opening.promise;
    expect(destroyed).toEqual(['a', 'b', 'c', 'd', 'worker']);
    expect(pending.size).toBe(4);
  });
});
