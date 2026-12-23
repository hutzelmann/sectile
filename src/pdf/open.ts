/**
 * Opens the PDFs of a deck: one worker for all of them, which PDF.js would else start per
 * document, and a few at a time.
 */
import { PDFWorker, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';

/** PDFs opening at once. */
const AT_ONCE = 4;

type Params = NonNullable<Parameters<typeof getDocument>[0]>;

/** What is used of PDF.js, for tests to stand in for it. */
export interface Opener {
  getDocument(params: Params): Pick<PDFDocumentLoadingTask, 'promise' | 'destroy'>;
  createWorker(): { destroy(): void };
}

interface OpenedSources {
  /** In the order of the inputs; null where a PDF could not be opened. */
  docs: (PDFDocumentProxy | null)[];
  failed: { index: number; error: unknown }[];
}

export interface OpeningSources {
  readonly promise: Promise<OpenedSources>;
  /** Ends every document, opened or opening, and then the worker. */
  destroy(): Promise<void>;
}

const PDFJS: Opener = {
  getDocument,
  createWorker: () => new PDFWorker(),
};

/**
 * `paramsOf` gives what `getDocument` takes for an input. `onProgress` is told how many are
 * open after each.
 */
export function openSources<Input>(
  inputs: readonly Input[],
  paramsOf: (input: Input) => Params,
  onProgress?: (open: number, total: number) => void,
  opener: Opener = PDFJS,
): OpeningSources {
  // All parameters before the worker: making them sets where the worker's script is.
  const params = inputs.map(paramsOf);
  const worker = opener.createWorker();
  const tasks: Pick<PDFDocumentLoadingTask, 'destroy'>[] = [];
  const opened: OpenedSources = { docs: inputs.map(() => null), failed: [] };
  let destroyed = false;
  let next = 0;
  let open = 0;

  const openNext = async () => {
    while (!destroyed && next < params.length) {
      const index = next++;
      try {
        const task = opener.getDocument({ ...params[index], worker: worker as PDFWorker });
        tasks.push(task);
        opened.docs[index] = await task.promise;
        onProgress?.(++open, params.length);
      } catch (error) {
        opened.failed.push({ index, error });
      }
    }
  };

  const lanes = Array.from({ length: Math.min(AT_ONCE, params.length) }, openNext);
  return {
    promise: Promise.all(lanes).then(() => opened),
    async destroy() {
      destroyed = true;
      await Promise.all(tasks.map((task) => task.destroy()));
      worker.destroy();
    },
  };
}
