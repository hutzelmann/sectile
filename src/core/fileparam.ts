/**
 * Checks the `file` parameter of the standalone page. Only a plain PDF file name in the
 * same folder is allowed: no path, no scheme, no host.
 */
export type FileChoice =
  | { ok: true; file: string }
  | { ok: false; reason: string };

const PLAIN_NAME = /^[^/\\:?#%\u0000-\u001f]+\.pdf$/i;

/** True for a plain PDF file name: no folder, no scheme, no leading dot. */
export function isPlainPdfName(name: string): boolean {
  return PLAIN_NAME.test(name) && !name.startsWith('.');
}

export function chooseFile(param: string | null, fallback = 'deck.pdf'): FileChoice {
  if (param === null || param === '') return { ok: true, file: fallback };
  if (!isPlainPdfName(param)) {
    return { ok: false, reason: 'This file name is not allowed. Only a PDF in the same folder can be shown.' };
  }
  return { ok: true, file: param };
}

/** What the fragment of the page address can carry. */
export interface HashState {
  /** Page label of the slide to show (`p=`). */
  slide: string | null;
  /** Selected slides as a range text (`sel=`), see `selection.ts`. */
  selection: string | null;
}

const decode = (value: string): string | null => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

/** Characters that are safe in a fragment and read better unescaped. */
const encode = (value: string): string =>
  encodeURIComponent(value).replace(/%3A/gi, ':').replace(/%2C/gi, ',').replace(/%2F/gi, '/');

/** Reads `#p=<label>&sel=<ranges>`. Parts that are missing, empty or malformed are null. */
export function parseHash(hash: string): HashState {
  const state: HashState = { slide: null, selection: null };
  for (const part of hash.replace(/^#/, '').split('&')) {
    const at = part.indexOf('=');
    if (at <= 0) continue;
    const value = decode(part.slice(at + 1));
    if (value === null || value === '') continue;
    const key = part.slice(0, at);
    if (key === 'p') state.slide = value;
    else if (key === 'sel') state.selection = value;
  }
  return state;
}

/** Writes the fragment for this state; empty when there is nothing to say. */
export function formatHash(state: HashState): string {
  const parts: string[] = [];
  if (state.slide !== null && state.slide !== '') parts.push(`p=${encode(state.slide)}`);
  if (state.selection !== null && state.selection !== '') parts.push(`sel=${encode(state.selection)}`);
  return parts.length ? `#${parts.join('&')}` : '';
}

/** Fragment for a deep link to a slide. */
export function labelToHash(label: string): string {
  return formatHash({ slide: label, selection: null });
}

/** Page label from a URL fragment, or null when the fragment names no slide. */
export function hashToLabel(hash: string): string | null {
  return parseHash(hash).slide;
}
