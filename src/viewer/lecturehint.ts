/*
 * What "About this PDF" says where several PDFs have no sections, and the prompt that asks an
 * assistant for a sections file for all of them: their names and page counts, no text of them.
 */
import { html, nothing, type TemplateResult } from 'lit';
import type { DocumentModel } from '../core/model.js';
import { sectionsPrompt } from '../core/prompt.js';
import { legacyCopy } from './clipboard.js';

async function copy(text: string, root: ShadowRoot): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return legacyCopy(text, root);
  }
}

/**
 * Null unless several PDFs are shown of which none has headings of its own. Contents and
 * folding work then, on the PDFs themselves, so nothing is dimmed.
 */
export function lectureHint(
  model: DocumentModel, files: readonly { name: string }[], root: ShadowRoot, say: (note: string) => void,
): TemplateResult | typeof nothing {
  if (model.sources.length < 2 || model.headings.some((heading) => heading.rank > 1)) return nothing;
  const ask = async () => {
    const pdfs = model.sources.map((source, i) => ({ name: files[i].name, facts: { pages: source.numPages } }));
    say(await copy(sectionsPrompt(pdfs), root)
      ? `Prompt for ${pdfs.length} PDFs copied. It holds their file names and no text of the slides.`
      : 'The browser did not allow the prompt to be copied.');
  };
  return html`
    <p class="info-line" data-testid="info-no-sections">These PDFs have no sections. An assistant can write them:
      give it the copied prompt with the PDFs, and add its answer as a text file beside them.</p>
    <button class="info-line-more" data-testid="info-prompt" @click=${ask}>Copy the prompt for all ${model.sources.length} PDFs</button>`;
}
