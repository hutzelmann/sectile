import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readRawDocument, type PdfDocumentLike } from '../../src/pdf/load.js';
import type { RawDocument } from '../../src/core/model.js';

/** Opens a generated fixture with PDF.js in Node. No DOM involved. */
export async function openFixture(name: string) {
  const path = fileURLToPath(new URL(`../fixtures/out/${name}`, import.meta.url));
  const data = new Uint8Array(readFileSync(path));
  return getDocument({ data, verbosity: 0, useSystemFonts: false }).promise;
}

export async function rawFixture(name: string): Promise<RawDocument> {
  const doc = await openFixture(name);
  try {
    return await readRawDocument(doc as unknown as PdfDocumentLike);
  } finally {
    await doc.loadingTask.destroy();
  }
}
