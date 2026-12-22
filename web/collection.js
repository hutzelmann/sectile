// What the web page decides about its collection of PDFs: what a file is, what it is called
// and what is said about it. No DOM.

/** Files up to this size are hashed, to recognise the same file; larger ones never are "the same". */
export const HASH_LIMIT = 256 * 1024 * 1024;

const HEADER = '%PDF-';
/** PDF.js accepts leading bytes before the header within this range. */
const HEAD_BYTES = 1024;

export function looksLikePdf(head) {
  const last = Math.min(head.length, HEAD_BYTES) - HEADER.length;
  for (let at = 0; at <= last; at++) {
    let i = 0;
    while (i < HEADER.length && head[at + i] === HEADER.charCodeAt(i)) i++;
    if (i === HEADER.length) return true;
  }
  return false;
}

/** The name, or with " (2)", " (3)" … before the extension when it is taken, without case. */
export function uniqueName(name, taken) {
  const used = new Set(Array.from(taken, (other) => other.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})${extension}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}

/** Which of the files given are taken into the collection, and under which names. */
export function intake(known, candidates) {
  const keys = new Set(known.map((entry) => entry.key).filter((key) => key !== null));
  const names = known.map((entry) => entry.name);
  const accepted = [];
  const refused = [];
  let ignored = 0;
  candidates.forEach((candidate, index) => {
    const { key, pdf, fromFolder } = candidate;
    if (!pdf) {
      if (fromFolder) ignored++;
      else refused.push({ name: candidate.name, reason: 'not-pdf' });
    } else if (key !== null && keys.has(key)) {
      refused.push({ name: candidate.name, reason: 'duplicate' });
    } else {
      const name = uniqueName(candidate.name, names);
      names.push(name);
      if (key !== null) keys.add(key);
      accepted.push({ index, name });
    }
  });
  return { accepted, refused, ignored };
}

const PROBLEMS = {
  password: 'needs a password. sectile cannot open protected PDFs.',
  damaged: 'is damaged or incomplete.',
  unreadable: 'could not be read.',
};

export function problemText(problem) {
  return PROBLEMS[problem];
}

const REASONS = { 'not-pdf': 'not a PDF', duplicate: 'already open' };

/** The sentence about the files just given. */
export function intakeNote(added, refused, ignored) {
  const sentences = [];
  if (added > 0) sentences.push(`${added} ${added === 1 ? 'PDF' : 'PDFs'} added.`);
  else if (refused.length > 0 || ignored > 0) sentences.push('No PDF added.');
  if (refused.length > 0) {
    sentences.push(`Not added: ${refused.map(({ name, reason }) => `${name} (${REASONS[reason]})`).join(', ')}.`);
  }
  if (ignored > 0) {
    sentences.push(ignored === 1 ? '1 other file in the folder was ignored.' : `${ignored} other files in the folder were ignored.`);
  }
  return sentences.join(' ');
}

/** The accessible name of a card. */
export function cardName(label, pages, size) {
  const count = pages === null ? [] : [`${pages} ${pages === 1 ? 'page' : 'pages'}`];
  return [label, ...count, size].join(', ');
}

/** A common beginning this long would fill a narrow control before the names part. */
const HIDES = 10;

function commonStart(a, b) {
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  return at;
}

const repeats = (list, i) => list.indexOf(list[i]) !== list.lastIndexOf(list[i]);

/**
 * What the toolbar's list calls each PDF, under its shelf's heading; the closed list shows this
 * alone. The label of its card, without a long beginning it has in common with others; with the
 * shelf behind it where two would read the same, and failing that the file name.
 */
export function choiceTexts(choices) {
  const short = choices.map(({ label }) => {
    const shared = choices.filter((other) => other.label !== label)
      .map((other) => commonStart(label, other.label)).filter((length) => length >= HIDES);
    if (shared.length === 0) return label;
    // Back to the start of the word in which they part.
    const cut = label.slice(0, Math.min(...shared)).search(/[^ _.-]*$/);
    return cut > 0 ? `…${label.slice(cut)}` : label;
  });
  const shelved = short.map((text, i) => (repeats(short, i) ? `${text} · ${choices[i].shelf}` : text));
  return shelved.map((text, i) => (repeats(shelved, i) ? choices[i].name : text));
}
