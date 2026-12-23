// Compares two versions of a real PDF as the viewer does, by slide text, and prints the result.
// Read-only. Usage: node test/diff.mjs <base.pdf> <current.pdf> [--list]   (run "npm run build" first)
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { buildModel, extractFrameText, readRawDocument } from '../dist/lib/reader.js';
import { diffSlides, slideSignatures, summarizeChanges } from '../dist/lib/watch-logic.js';

const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (files.length !== 2) {
  console.error('usage: node test/diff.mjs <base.pdf> <current.pdf> [--list]');
  process.exit(2);
}

async function read(file) {
  const task = getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 });
  const doc = await task.promise;
  const model = buildModel(await readRawDocument(doc));
  const texts = [];
  for (const frame of model.frames) texts.push(await extractFrameText(doc, frame.pages));
  await task.destroy();
  return { model, texts, signatures: slideSignatures(model.frames, texts) };
}

const start = Date.now();
const [base, current] = [await read(files[0]), await read(files[1])];
const read_ms = Date.now() - start;
const diffStart = performance.now();
const diff = diffSlides(base.signatures, current.signatures);
const summary = summarizeChanges(diff, current.model.frames, base.model.frames);
console.log(`base ${base.model.frames.length} frames, current ${current.model.frames.length} frames; ` +
  `read in ${read_ms} ms, compared in ${(performance.now() - diffStart).toFixed(1)} ms`);
console.log(JSON.stringify(summary.counts));
if (process.argv.includes('--list')) {
  const short = (text) => (text.length > 110 ? `${text.slice(0, 110)}…` : text);
  current.model.frames.forEach((frame, i) => {
    if (diff.status[i] === 'same') return;
    console.log(`${diff.status[i].padEnd(8)}${frame.label}  ${frame.title ?? ''}`);
    if (diff.status[i] === 'changed') {
      const old = base.model.frames[diff.baseOf[i]];
      console.log(`    was ${old.label}: ${short(base.signatures[diff.baseOf[i]].text)}`);
      console.log(`    now ${frame.label}: ${short(current.signatures[i].text)}`);
    } else if (diff.status[i] === 'moved') {
      console.log(`    was ${base.model.frames[diff.baseOf[i]].label}`);
    }
  });
  for (const slide of summary.removed) console.log(`removed ${slide.label}  ${slide.title ?? ''}  (after ${slide.after ?? 'the start'})`);
}
