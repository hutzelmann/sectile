/* When a build of a PDF is over, and which states belong to one build. Pure logic; the
   server of `sectile watch` looks at the files. */

/** What says that the build of a PDF is over. */
export type BuildSignal =
  /** Nothing but the PDF itself. */
  | { kind: 'quiet' }
  /** A file the build writes last; `{name}` is the PDF's stem. */
  | { kind: 'done'; path: string }
  /** A file that exists while the build runs. */
  | { kind: 'busy'; path: string };

/** How long after a state was taken up the next one still belongs to its build, in milliseconds. */
export const MERGE_MS = 3000;

/**
 * True while the PDF must not be taken up. `file` is what the server found where the signal
 * names a file.
 */
export function stillBuilding(
  signal: BuildSignal, pdfTime: number, file: { exists: boolean; mtimeMs: number },
): boolean {
  if (signal.kind === 'done') return file.exists && file.mtimeMs < pdfTime;
  return signal.kind === 'busy' && file.exists;
}

/** Whether a new state belongs to the build of the state before it, taken up at `taken`. */
export function sameBuild(previous: { taken: number }, now: number, mergeMs: number): boolean {
  return now - previous.taken < mergeMs;
}
