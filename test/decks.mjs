// Prints how sectile reads real PDFs: frames, mode chosen for leaf bookmarks, headings.
// Read-only. Usage: node test/decks.mjs <file.pdf> [...]   (run "npm run build" first)
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildModel, readRawDocument } from '../dist/lib/reader.js';

for (const file of process.argv.slice(2)) {
  const task = getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 });
  const doc = await task.promise;
  const raw = await readRawDocument(doc);
  const model = buildModel(raw);
  const levels = {};
  for (const heading of model.headings) levels[`h${heading.level}`] = (levels[`h${heading.level}`] ?? 0) + 1;
  const titled = model.frames.filter((frame) => frame.title !== null).length;
  const steps = model.frames.filter((frame) => frame.pages.length > 1).length;
  const labels = new Set(model.frames.map((frame) => frame.label));
  console.log(`${basename(file)}: ${model.numPages} pages, ${model.frames.length} frames ` +
    `(${steps} with overlay steps, ${model.frames.length - labels.size} repeated labels), ` +
    `leaf bookmarks as ${model.leafBookmarks}, headings ${JSON.stringify(levels)}, ` +
    `${titled} titled frames, ${model.frames.filter((frame) => frame.heading === null).length} in the leading group`);
  await task.destroy();
}
