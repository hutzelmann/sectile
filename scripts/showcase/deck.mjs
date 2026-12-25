// The showcase deck: an invented course on baking bread, as slides that look like slides, for
// the pictures in the documentation. Tests use the plain decks of test/fixtures instead.
// Usage: node scripts/showcase/deck.mjs [file.pdf]   (default: showcase.pdf)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writePdf } from '../../test/fixtures/pdfwriter.mjs';
import { H, INK, LEFT, MUTED, W, bars, bullets, chart, formula, lyingBars, rect, schedule, table, text } from './draw.mjs';
import { bigNumber, crumb, divider, floatTest, flow, grain, loaf, network, pot, scoring, stretchFold, titlePage, windowpane } from './pictures.mjs';

const TITLE = 'Bread at Home';
const WARM = '#c2571a';
const COOL = '#3b6fb6';
const GREEN = '#2f7d6b';

/** Points of a curve that rises slowly, then fast, then levels off. */
const rise = (to, half, pace, until) =>
  Array.from({ length: 25 }, (_, i) => [until * i / 24, to / (1 + Math.exp(-(until * i / 24 - half) * pace))]);

/** Lines that appear one per step. */
const stepwise = (items) => ({ steps: items.length, body: (accent, step) => bullets(items, accent, { shown: step }) });
const list = (items) => ({ body: (accent) => bullets(items, accent) });

const recipe = (rows, note) => ({
  body: (accent) => table(['Ingredient', 'Weight', 'Share'], rows, accent, { widths: [150, 76, 76] }) +
    text(346, 152, note[0], 13, { bold: true }) + text(346, 135, note[1], 10.5, { color: MUTED }) + loaf(390, 70, 0.45),
});

const RISE = {
  xs: { from: 0, to: 8, ticks: [0, 2, 4, 6, 8] }, ys: { from: 0, to: 2.2, ticks: [1, 2] },
  xLabel: 'hours', yLabel: 'volume', curves: [
    { color: WARM, name: '28 \xb0C', points: rise(2.1, 2.2, 1.6, 6) },
    { color: GREEN, name: '22 \xb0C', points: rise(2.05, 3.8, 1.1, 7.4) },
    { color: COOL, name: '16 \xb0C', points: rise(1.9, 5.6, 0.75, 8) },
  ],
};

const STARTER = {
  xs: { from: 0, to: 12, ticks: [0, 4, 8, 12] }, ys: { from: 0, to: 3.2, ticks: [1, 2, 3] },
  xLabel: 'hours after feeding', yLabel: 'height', curves: [
    { color: WARM, name: 'starter', points: Array.from({ length: 25 }, (_, i) => [i / 2, 1 + 2 * Math.exp(-(((i / 2 - 6.5) / 2.6) ** 2))]) },
  ],
};

const OVEN = {
  xs: { from: 0, to: 50, ticks: [0, 10, 20, 30, 40, 50] }, ys: { from: 0, to: 270, ticks: [100, 200] },
  xLabel: 'minutes', yLabel: '\xb0C', curves: [
    { color: WARM, name: 'oven', points: [[0, 250], [3, 215], [10, 235], [20, 240], [22, 225], [50, 220]] },
    { color: COOL, name: 'crumb', points: rise(98, 12, 0.2, 50) },
  ],
};

/** The chapters: sections of slides; `group` opens a subsection for the slides after it. */
const CHAPTERS = [
  { title: 'Ingredients', accent: WARM, sections: [
    { title: 'Flour', slides: [
      { group: 'The grain' },
      { title: 'Wheat grain', body: () => grain() },
      { title: 'Milling', body: (a) => flow([['Clean', 'sieve, wash'], ['Mill', 'between rollers'], ['Sift', 'bran out'], ['Flour', 'rest 2 weeks']], a) },
      { title: 'Whole grain', ...list([['Whole grain: all three parts', 'more taste, drinks more water'], ['White: the endosperm alone', 'rises higher, keeps longer']]) },
      { group: 'Types of flour' },
      { title: 'Flour types', body: (a) => table(['Flour', 'Protein', 'Good for'], [['Soft wheat', '9 %', 'cakes, biscuits'], ['All-purpose', '11 %', 'rolls, flatbread'], ['Bread flour', '13 %', 'tall loaves'], ['Rye', '8 %', 'dense, dark bread']], a, { widths: [130, 84, 180] }) },
      { title: 'Protein', body: (a) => bars([['Rye', 8], ['Soft', 9], ['All-purpose', 11], ['Bread', 13], ['Durum', 14]], a, { unit: ' %', max: 16 }) },
      { title: 'Choosing', ...stepwise(['Tall and airy: bread flour', 'Soft and tender: all-purpose', 'Dark and dense: rye with wheat']) },
      { title: 'Rye', ...list([['Little gluten, much starch', 'the loaf stays low and moist'], ['Needs sourdough', 'acid keeps the crumb from turning gummy']]) },
      { title: 'Storage', body: (a) => bigNumber('6', ['months, white flour', 'cool, dry and closed', 'whole grain: 3 months'], a) },
    ] },
    { title: 'Water, salt and yeast', slides: [
      { group: 'Water' },
      { title: 'Percentages', body: (a) => formula(['hydration = water / flour \xd7 100 %'], a, ['700 g water on 1000 g flour is 70 %.', 'Every ingredient is given as a share of the flour.']) },
      { title: 'Hydration', body: (a) => lyingBars([['Bagel', 57], ['Sandwich', 63], ['Baguette', 68], ['Country loaf', 75], ['Ciabatta', 82]], a, { unit: ' %', max: 90 }) },
      { title: 'Temperature', body: (a) => formula(['water = 3 \xd7 target - room - flour'], a, ['Target 25 \xb0C, room 21 \xb0C, flour 20 \xb0C:', 'water at 34 \xb0C.']) },
      { group: 'Salt' },
      { title: 'Why salt', ...list(['Brings out the taste', 'Tightens the gluten', 'Slows the yeast']) },
      { title: 'How much', body: (a) => bigNumber('2 %', ['of the flour weight', '20 g on 1 kg of flour', 'less than 1.5 %: bland, slack'], a) },
      { group: 'Yeast' },
      { title: 'Yeast types', body: (a) => table(['Form', 'On 500 g flour', 'Keeps'], [['Fresh', '10 g', '2 weeks, cold'], ['Active dry', '5 g', '1 year'], ['Instant', '3 g', '2 years']], a, { widths: [120, 130, 140] }) },
      { title: 'How it works', body: (a) => formula(['sugar  ->  gas + alcohol + taste'], a, ['The gas is held by the gluten: the dough rises.', 'Slow and cool gives more taste than fast and warm.']) },
      { title: 'Less is more', body: (a) => lyingBars([['10 g fresh', 2], ['5 g', 4], ['2 g', 8], ['1 g, cool', 14]], a, { unit: ' h', max: 16 }) },
    ] },
  ] },
  { title: 'Dough', accent: GREEN, sections: [
    { title: 'Making the dough', slides: [
      { group: 'Starter' },
      { title: 'After feeding', steps: 2, body: (a, step) => (step > 1 ? rect(196, 46, 62, 118, '#fbe9dc') + text(227, 170, 'bake now', 12, { bold: true, color: a, align: 'center' }) : '') + chart(STARTER) },
      { title: 'A day with a starter', body: () => schedule([['Feed', 8, 9, WARM], ['Rest, warm', 9, 15, '#e9b78f'], ['Bake', 15, 17, GREEN], ['Fridge', 17, 20, COOL]], { from: 8, to: 20, ticks: [8, 11, 14, 17, 20] }) },
      { title: 'Is the starter ready?', body: (a) => floatTest(a) },
      { group: 'Mixing' },
      { title: 'Mixing order', ...stepwise(['Flour and water first', 'Rest 30 minutes', 'Then yeast and salt']) },
      { title: 'Why the rest helps', body: (a) => bigNumber('30', ['minutes of rest', 'the flour drinks the water', 'kneading takes half as long'], a) },
      { group: 'Kneading' },
      { title: 'The gluten network', body: (a) => network(a) },
      { title: 'Kneading by hand', ...list([['Push away with the heel of the hand'], ['Fold back, turn a quarter'], ['10 minutes, no extra flour']]) },
      { title: 'The windowpane test', body: (a) => windowpane(a) },
    ] },
    { title: 'Fermentation', slides: [
      { title: 'Rise over time', steps: 3, body: (_, step) => chart({ ...RISE, shown: step }) },
      { title: 'Temperature and time', body: (a) => table(['Dough at', 'Doubles in', 'Taste'], [['28 \xb0C', '2 h', 'mild'], ['22 \xb0C', '4 h', 'rounded'], ['16 \xb0C', '6 h', 'nutty'], ['5 \xb0C', '14 h', 'sour, deep']], a, { widths: [120, 110, 150] }) },
      { title: 'Stretch and fold', body: (a) => stretchFold(a) },
      { title: 'The poke test', ...list([['Springs back at once', 'not yet'], ['Springs back slowly', 'bake now'], ['Stays down', 'too late: shape again']]) },
    ] },
    { title: 'Shaping', slides: [
      { title: 'A round loaf', ...list(['Fold the edges to the middle', 'Turn it over', 'Drag it towards you to tighten']) },
      { title: 'Scoring patterns', body: () => scoring() },
      { title: 'The last rise', body: (a) => bigNumber('45', ['minutes at room temperature', 'or overnight in the fridge', 'seam up, in a floured basket'], a) },
    ] },
  ] },
  { title: 'Baking', accent: '#a8324a', sections: [
    { title: 'The oven', slides: [
      { title: 'Heat in the oven and the loaf', steps: 2, body: (_, step) => chart({ ...OVEN, shown: step }) },
      { title: 'Why steam', ...list(['The skin stays soft: the loaf can grow', 'Starch on the skin turns glossy', 'After 20 minutes: let it out']) },
      { title: 'Baking in a pot', body: (a) => pot(a) },
      { title: 'Baking times', body: (a) => table(['Bread', 'Oven', 'Time'], [['Rolls', '230 \xb0C', '18 min'], ['Baguette', '250 \xb0C', '22 min'], ['Loaf, 750 g', '240 \xb0C', '45 min'], ['Rye, 1 kg', '220 \xb0C', '60 min']], a, { widths: [150, 110, 110] }) },
    ] },
    { title: 'Crust and crumb', slides: [
      { title: 'Why crust browns', body: (a) => formula(['sugar + protein  ->  brown crust'], a, ['Starts at about 140 \xb0C, on the dry surface only.', 'The crumb stays below 100 \xb0C and stays pale.']) },
      { title: 'Crumb structures', body: () => crumb() },
      { title: 'Let it cool', body: (a) => bigNumber('1 h', ['on a rack before cutting', 'the crumb sets while it cools', 'cut warm, it turns gummy'], a) },
      { title: 'Storing bread', body: (a) => table(['Where', 'Keeps', 'Crust'], [['Paper bag', '2 days', 'crisp'], ['Bread box', '4 days', 'softer'], ['Freezer, sliced', '3 months', 'toast it']], a, { widths: [150, 110, 110] }) },
    ] },
  ] },
  { title: 'Recipes', accent: COOL, sections: [
    { title: 'Everyday loaves', slides: [
      { title: 'Country loaf', ...recipe([['Bread flour', '500 g', '100 %'], ['Water', '375 g', '75 %'], ['Starter', '100 g', '20 %'], ['Salt', '10 g', '2 %']], ['Makes 1 loaf', '45 min at 240 \xb0C']) },
      { title: 'Sandwich bread', ...recipe([['All-purpose flour', '500 g', '100 %'], ['Milk', '315 g', '63 %'], ['Butter', '40 g', '8 %'], ['Yeast, salt', '13 g', '2.6 %']], ['Makes 1 tin', '35 min at 200 \xb0C']) },
      { title: 'Rye bread', ...recipe([['Rye flour', '350 g', '70 %'], ['Bread flour', '150 g', '30 %'], ['Water', '400 g', '80 %'], ['Starter, salt', '160 g', '32 %']], ['Makes 1 loaf', '60 min at 220 \xb0C']) },
      { title: 'A loaf on a working day', body: () => schedule([['Mix', 18, 18.5, WARM], ['Fold', 18.5, 21, '#e9b78f'], ['Shape', 21, 21.5, GREEN], ['Fridge', 21.5, 24, COOL]], { from: 18, to: 24, ticks: [18, 20, 22, 24] }) },
    ] },
    { title: 'When it goes wrong', slides: [
      { title: 'Dense crumb', ...list([['Too little time', 'let it rise until it doubles'], ['Too little water', 'add 5 % next time']]) },
      { title: 'A flat loaf', ...list([['Risen too long', 'use the poke test'], ['Shaped too loosely', 'tighten the skin']]) },
      { title: 'How often it works', body: (a) => bars([['1st', 40], ['2nd', 60], ['3rd', 75], ['5th', 90], ['10th', 97]], a, { unit: ' %', max: 110 }) },
    ] },
  ] },
];

/** What every slide has around its content: the title, a rule in the chapter's colour, a foot. */
const slide = (title, accent, label, body) =>
  text(LEFT, H - 44, title, 24, { bold: true }) + rect(LEFT, H - 55, 34, 3.5, accent) + body +
  text(LEFT, 10, TITLE, 8, { color: MUTED }) + text(W - LEFT, 10, label, 8, { color: MUTED, align: 'right' });

/** The slides of a section and their bookmarks; a subsection holds the slides after its `group`. */
function sectionOf({ title, slides }, accent, push) {
  const section = { title, children: [] };
  let target = section;
  for (const { group, title: name, steps = 1, body } of slides) {
    if (group) {
      target = { title: group, children: [] };
      section.children.push(target);
      continue;
    }
    const first = push(steps, (label, step) => slide(name, accent, label, body(accent, step)));
    target.page ??= first;
    section.page ??= first;
    target.children.push({ title: name, page: first });
  }
  return section;
}

/** The deck as the PDF writer takes it. Pages that build one slide up share its label. */
export function showcaseDeck() {
  const pages = [];
  /** Adds the pages of one slide and returns the first. */
  const push = (steps, draw) => {
    const label = String(new Set(pages.map((page) => page.label)).size + 1);
    for (let step = 1; step <= steps; step++) pages.push({ label, draw: draw(label, step) });
    return pages.length - steps;
  };
  push(1, () => titlePage(TITLE, 'From flour to a finished loaf', WARM));
  const plan = push(1, (label) => slide('Four parts', INK, label, bullets(CHAPTERS.map(({ title, sections }) =>
    [title, sections.map((section) => section.title).join(', ')]), WARM, { size: 15, y: H - 78 })));
  const outline = [{ title: 'Four parts', page: plan }];
  CHAPTERS.forEach(({ title, accent, sections }, i) => {
    const chapter = { title, children: [] };
    chapter.page = push(1, () => divider(i + 1, title, sections.map((section) => section.title), accent));
    for (const section of sections) chapter.children.push(sectionOf(section, accent, push));
    outline.push(chapter);
  });
  return { size: [W, H], pages, outline, title: TITLE };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] ?? 'showcase.pdf';
  writeFileSync(file, writePdf(showcaseDeck()));
  console.log(`${file}: ${showcaseDeck().pages.length} pages`);
}
