// A generated deck whose slides repeat their titles, for the tests of names: runs of slides
// with one printed title that each show something else, a slide that builds up under one
// title, a title that is a whole question, and a title slide that repeats the name of the
// deck. All of its content is invented.

const SLIDE = [453.543, 255.118];
const BACKGROUND = [0.99, 0.97, 0.93];

/** A slide: its printed title and what it shows below. `figure` draws a box with that caption. */
const slide = (title, body, figure = null) => ({ title, body, figure });

/** The chapters; each begins with a divider that holds its name alone. */
const CHAPTERS = [
  ['Dough', [
    slide('Ingredients', ['Flour, water, salt and yeast', 'Weigh everything: 500 g flour, 350 g water']),
    slide('Kneading', ['By hand: push, fold and turn', 'Ten minutes on a floured board']),
    slide('Kneading', ['With a machine: the hook at low speed', 'Six minutes, scrape the bowl once']),
    slide('Kneading', ['The window test', 'Stretch a piece thin: light shows through and it does not tear']),
    slide('Kneading', ['Common mistakes', 'Too much flour on the board, stopping too early']),
    slide('Why does the dough rise and what does the yeast need for it?', ['Yeast eats sugar and gives off gas', 'It needs warmth, water and time']),
    slide('Resting', ['First rest: one hour in a covered bowl']),
    slide('Resting', ['First rest: one hour in a covered bowl', 'Fold the dough once after thirty minutes']),
    slide('Resting', ['First rest: one hour in a covered bowl', 'Fold the dough once after thirty minutes', 'Second rest: forty minutes in the basket']),
  ]],
  ['Baking', [
    slide('The oven', ['Heat to 250 degrees with the pot inside'], 'Figure: temperature over the first hour'),
    slide('The oven', ['Steam keeps the crust soft at first'], 'Figure: steam in the first ten minutes'),
    slide('The oven', ['Lower to 220 degrees after twenty minutes'], 'Figure: colour of the crust by minute'),
    slide('Scoring', ['One long cut lets the loaf open', 'Hold the blade flat']),
    slide('Is it done?', ['Knock on the bottom: it sounds hollow', 'Inside it has 96 degrees']),
    slide('Cooling', ['One hour on a rack before cutting']),
  ]],
  ['Keeping', [
    slide('Storage', ['In a cloth bag: three days', 'Cut side down on a board']),
    slide('Storage', ['In the freezer: three months', 'Slice before freezing']),
    slide('Storage', ['Old bread: toast, crumbs, bread soup']),
    slide('Sourdough', ['A starter of flour and water replaces the yeast', 'Feed it every day for a week']),
    slide('Sourdough', ['Keeping the starter: in the fridge, fed once a week']),
  ]],
];

const NAME = 'Bread at Home';

/** The pages in order: the printed title of each, and its lines of text. */
function pages() {
  const list = [
    { title: NAME, lines: [NAME, 'A generated deck about baking'] },
    { title: 'Agenda', lines: ['Agenda', ...CHAPTERS.map(([chapter], i) => `${i + 1}  ${chapter}`)] },
  ];
  for (const [chapter, slides] of CHAPTERS) {
    list.push({ title: chapter, lines: [chapter] });
    for (const { title, body, figure } of slides) list.push({ title, lines: [title, ...body], figure });
    list.push({ title: 'Summary', lines: ['Summary', `What to remember about ${chapter.toLowerCase()}`] });
  }
  list.push({ title: 'Questions', lines: ['Questions'] });
  return list;
}

/** The deck with one bookmark per page, each the printed title, and no sections. */
export function repeatsDeck() {
  return {
    size: SLIDE,
    labels: false,
    title: NAME,
    outline: pages().map(({ title }, page) => ({ title, page })),
    pages: pages().map(({ lines, figure }) => ({
      bg: BACKGROUND,
      lines: [
        ...lines.map((text, i) => ({ text, size: i === 0 ? 20 : 11 })),
        ...(figure ? [{ text: figure, size: 8, x: 250, y: 60 }] : []),
      ],
      ...(figure ? { rects: [{ rect: [250, 75, 150, 90], color: [0.75, 0.55, 0.3] }] } : {}),
    })),
  };
}
