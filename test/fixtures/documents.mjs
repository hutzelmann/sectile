// Generated text documents, for the tests of sections that come from outside the PDF: a thesis
// with a printed table of contents whose printed page numbers are not the positions of the
// pages, and a short exam. Neither has bookmarks or page labels. All content is invented.

const A4 = [595.276, 841.89];
const LINES = 42;

const SUBJECTS = ['The timetable', 'A ferry', 'The harbour master', 'Each crossing', 'The model', 'A late tide', 'The solver', 'Every berth'];
const VERBS = ['depends on', 'is delayed by', 'has to respect', 'is planned around', 'rarely changes', 'is bounded by', 'can absorb', 'moves with'];
const OBJECTS = ['the height of the water', 'the turnaround time', 'the next departure', 'the draught of the vessel', 'a fixed crew shift', 'the slack in the plan', 'the weather window', 'the tidal gate'];

/** Running text that says nothing, the same on every run. */
function filler(seed, lines) {
  return Array.from({ length: lines }, (_, i) => {
    const n = seed * 31 + i * 7;
    return `${SUBJECTS[n % 8]} ${VERBS[(n >> 1) % 8]} ${OBJECTS[(n >> 2) % 8]}, and ${SUBJECTS[(n + 3) % 8].toLowerCase()} ${VERBS[(n + 5) % 8]} ${OBJECTS[(n + 1) % 8]}.`;
  });
}

const text = (line) => ({ text: line, size: 9.5 });

/** Chapters of the thesis: number, name, pages, and sections as name and the page of the chapter they begin on. */
const THESIS = [
  ['1', 'Introduction', 6, [['Motivation', 0], ['Research Questions', 2], ['Outline of the Thesis', 4]]],
  ['2', 'Background', 12, [['Tides and Tidal Gates', 0], ['Timetabling as Planning', 4], ['Related Work', 8]]],
  ['3', 'A Model of Tide-Aware Timetables', 14, [['Vessels, Berths and Crossings', 0], ['Constraints from the Water Level', 5], ['Objective', 10]]],
  ['4', 'Solving the Model', 12, [['A Greedy Baseline', 0], ['Constraint Programming', 3], ['Repair after Delays', 8]]],
  ['5', 'Evaluation', 14, [['Three Harbours', 0], ['Punctuality', 4], ['Running Time', 8], ['Threats to Validity', 12]]],
  ['6', 'Discussion', 6, [['What the Model Leaves Out', 0], ['Use in Practice', 3]]],
  ['7', 'Conclusion', 3, []],
  ['', 'Bibliography', 4, []],
  ['A', 'Measured Water Levels', 5, []],
];

const NAME = 'Tide-Aware Timetables for Small Ferry Lines';

/**
 * The thesis: a title page, an abstract and two pages of contents, numbered i to iv at the
 * foot, then 76 pages numbered from 1. The contents print these numbers, so every one of them
 * is 4 less than the position of its page.
 */
export function thesis() {
  const contents = [];
  const body = [];
  let printed = 1;
  THESIS.forEach(([number, name, length, sections], c) => {
    const chapter = number ? `${number.length === 1 && number >= 'A' && number <= 'Z' ? `Appendix ${number}` : number}  ${name}` : name;
    contents.push({ line: chapter, page: printed, level: 0 });
    for (let p = 0; p < length; p++) {
      const here = sections.map(([section, at], s) => ({ title: `${number}.${s + 1}  ${section}`, at })).filter(({ at }) => at === p);
      const lines = p === 0 ? [{ text: chapter, size: 20 }, text('')] : [];
      let left = LINES - (p === 0 ? 4 : 0);
      here.forEach(({ title }) => {
        contents.push({ line: title, page: printed + p, level: 1 });
        // A section that does not open its chapter begins part of the way down the page.
        const above = p === 0 ? 0 : 9;
        lines.push(...filler(c * 100 + p, above).map(text), { text: title, size: 13 }, text(''));
        left -= above + 3;
      });
      lines.push(...filler(c * 100 + p + 50, left).map(text));
      body.push({ lines, printed: String(printed + p) });
    }
    printed += length;
  });
  const dots = (line, page, level) => {
    const head = `${'    '.repeat(level)}${line}`;
    return text(`${head} ${'. '.repeat(Math.max(2, 44 - Math.ceil(head.length / 2)))}${page}`);
  };
  const toc = contents.map(({ line, page, level }) => dots(line, page, level));
  const front = [
    { lines: [text(''), text(''), { text: NAME, size: 20 }, text(''), text('A generated thesis'), text('Department of Invented Studies')], printed: null },
    { lines: [{ text: 'Abstract', size: 20 }, text(''), ...filler(1, 18).map(text)], printed: 'ii' },
    { lines: [{ text: 'Contents', size: 20 }, text(''), ...toc.slice(0, 24)], printed: 'iii' },
    { lines: toc.slice(24), printed: 'iv' },
  ];
  const pages = [...front, ...body].map(({ lines, printed: number }) => ({
    lines: [...lines, ...(number ? [{ text: number, size: 9, x: 290, y: 40 }] : [])],
  }));
  return { size: A4, pages, labels: false, title: NAME };
}

/** Tasks of the exam: name, points, parts, and whether the task goes on over a second page. */
const TASKS = [
  ['Tides', 12, ['Name the two forces that cause tides.', 'Why is there a spring tide twice a month?', 'Sketch the water level over one day.'], false],
  ['Reading a Timetable', 10, ['When does the last ferry leave on Sunday?', 'Which crossings wait for the tidal gate?'], false],
  ['Planning a Crossing', 20, ['Compute the latest departure for a draught of 2 m.', 'Add a second vessel to the plan.', 'Which constraint is violated first?', 'Repair the plan after a delay of 20 minutes.'], true],
  ['Greedy or Exact', 8, ['Give a timetable on which the greedy rule fails.', 'How much later is it than the best one?'], false],
];

/** A written exam of six pages: a cover with the table of points, then four tasks, the third on two pages. */
export function exam() {
  const cover = [
    { text: 'Written Exam: Harbour Logistics', size: 20 }, text(''), text('A generated exam. Winter term, 90 minutes, 50 points.'),
    text('Name: ____________________    Number: ____________'), text(''),
    ...TASKS.map(([name, points], i) => text(`Task ${i + 1}    ${name}    ____ / ${points}`)),
    text(''), text('Aids: one handwritten sheet. No calculators.'),
  ];
  const pages = [{ lines: cover }];
  TASKS.forEach(([name, points, parts, long], i) => {
    const part = (line, p) => [text(`${'abcd'[p]})  ${line}`), ...Array.from({ length: 6 }, () => text(''))];
    const first = long ? parts.slice(0, 2) : parts;
    pages.push({ lines: [{ text: `Task ${i + 1}: ${name} (${points} points)`, size: 15 }, text(''), ...first.flatMap(part)] });
    if (long) pages.push({ lines: parts.slice(2).flatMap((line, p) => part(line, p + 2)) });
  });
  pages.forEach((page, i) => page.lines.push({ text: `Harbour Logistics, page ${i + 1} of ${pages.length}`, size: 8, x: 230, y: 40 }));
  return { size: A4, pages, labels: false, title: 'Written Exam' };
}
