// What the list of `sectile watch` says of each PDF: its title, subject, keywords and pages.
import { readFile } from 'node:fs/promises';

/** PDF.js for Node, loaded the first time a PDF's fields are read. */
let pdfjs = null;

/**
 * Title, Subject, Keywords and page count of a PDF, or null when it cannot be read. Reads the
 * whole file: the copies in the store are whole by construction.
 */
async function readFields(file) {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs');
  const { getDocument } = await pdfjs;
  let task = null;
  try {
    task = getDocument({ data: new Uint8Array(await readFile(file)), verbosity: 0, isEvalSupported: false, useSystemFonts: false });
    const doc = await task.promise;
    const { info } = await doc.getMetadata();
    const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
    return { pages: doc.numPages, title: text(info?.Title), subject: text(info?.Subject), keywords: text(info?.Keywords) };
  } catch {
    return null;
  } finally {
    await task?.destroy().catch(() => {});
  }
}

/**
 * The fields of each PDF's current state, read one file at a time after its build was
 * announced, so that a notice never waits for them. `learn(name)` asks for those of a PDF of
 * `files`; `changed` is told when some became known. `stop` ends the reading.
 */
export function fieldReader({ files, pathOf, changed }) {
  const toRead = new Set();
  let reading = false;
  let stopped = false;
  async function read() {
    reading = true;
    let learnt = false;
    while (toRead.size > 0 && !stopped) {
      const [next] = toRead;
      toRead.delete(next);
      const entry = files.get(next);
      if (!entry?.ring) continue;
      const head = entry.ring.head;
      const fields = await readFields(pathOf(entry, head));
      // Read from a state that is still the current one, else its successor is queued.
      if (!fields || entry.ring.head !== head) continue;
      if (JSON.stringify(fields) !== JSON.stringify(entry.fields)) learnt = true;
      entry.fields = fields;
    }
    reading = false;
    if (learnt && !stopped) changed();
  }
  return {
    learn(name) {
      toRead.add(name);
      if (!reading) void read();
    },
    stop() { stopped = true; },
  };
}
