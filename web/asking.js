// What the list asks an AI assistant for, and the prompt that asks for groups alone. Pure: no page.

/**
 * What the offer above the PDFs asks for: 'both' groups and sections, 'sections' alone, 'groups'
 * alone, or null where there is nothing to ask. The button, the dialog and the prompt go by it.
 * `pdfs`: how many are asked about; `lacking`: how many of the list have no table of contents;
 * `one`: one group holds all that are asked about; `groups`: how many groups the list has;
 * `alone`: an answer said that every PDF stands alone, and none was added since.
 */
export function askFor({ pdfs, lacking, one, groups, alone }) {
  if (lacking > 0) return pdfs > 1 && !one ? 'both' : 'sections';
  return pdfs > 1 && groups === 0 && !alone ? 'groups' : null;
}

/** What the button of the offer says. */
export const ASK_WORDS = { both: 'Add groups and sections with AI', sections: 'Add sections with AI', groups: 'Add groups with AI' };

/** What the first page of a PDF begins with, in the prompt: at most this many characters. */
const FIRST_WORDS = 160;

function cut(text) {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= FIRST_WORDS) return line;
  const space = line.lastIndexOf(' ', FIRST_WORDS);
  return line.slice(0, space > 0 ? space : FIRST_WORDS);
}

/**
 * The prompt that asks what each PDF is called and which belong together, and nothing of
 * sections. It needs no PDF attached: it carries the file names, the page counts, and of each
 * first page its title (`title`) or its first words (`words`), where they are known.
 */
export function groupsPrompt(pdfs) {
  const known = ({ name, pages, title, words }) => [`file: ${name}`, `pages: ${pages}`,
    ...(title ? [`its title: ${cut(title)}`] : []), ...(words && cut(words) !== cut(title ?? '') ? [`its first page begins: ${cut(words)}`] : [])].join('\n');
  const headers = pdfs.map(({ name, pages }) => `file: ${name}\npages: ${pages}\ntitle: …\ngroup: …`).join('\n\n');
  return `Say which of some PDFs belong together

I have ${pdfs.length} PDFs. Tell me what each is called and which of them belong together, such as the chapters of one course, the parts of one book, or the exams of one subject. You do not get the PDFs: go by their file names, their page counts and what their first pages say, as listed below. Do not ask for the PDFs.

The PDFs
${pdfs.map(known).join('\n\n')}

The format
Answer with one code block and in it nothing but this:
- first the line "sectile: 1";
- then for each PDF the header lines below, copied exactly and in an order that reads well within each group, except that you fill in the lines that end in "…";
- "group:" is the name of what the PDF belongs to (a course, a book, a series), in the same words for all PDFs that belong together; for a PDF that stands alone write "group: -". Put no PDFs together that only happen to be of the same kind;
- "title:" is the name of this PDF's own part: it tells the PDF from the others and reads like theirs ("Chapter 0: Start" beside "Chapter 1: Soil"). Leave the line out where nothing tells; a person, a date or an institution is no title;
- no other lines: no chapters, no sections, no page numbers.

The header lines
${headers}

Check before you answer
1. Every PDF has its "file:" and "pages:" lines as given, and one "group:" line.
2. PDFs of one group have exactly the same words after "group:", and no group has one PDF alone: that PDF has "group: -".
3. No two PDFs have the same "title:", and none has the name of its group as its title.
Fix what fails and check again.
`;
}
