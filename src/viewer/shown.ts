/*
 * The page shown enlarged or presented, as a host is told of it, and when it is another one.
 */
import { headingPath, pageAt, sourcePage, type DocumentModel } from '../core/model.js';
import type { ShownPage } from './extension.js';

/** What is shown at this step of this slide; null where the model has none such. */
export function shownPage(
  model: DocumentModel, at: { frame: number; step: number },
  { readTitle, name, mode }: { readTitle: string | null; name: string; mode: ShownPage['mode'] },
): ShownPage | null {
  const frame = model.frames[at.frame];
  if (!frame || at.step >= frame.pages.length) return null;
  const pageIndex = pageAt(model, frame, at.step);
  return {
    frameIndex: frame.index, step: at.step, pageIndex, pageLabel: frame.label, number: frame.label,
    title: frame.title, readTitle,
    source: { index: frame.source, name, title: model.sources[frame.source].title, page: sourcePage(model, pageIndex).page },
    headings: headingPath(frame.heading).map((heading) => heading.title), mode,
  };
}

/** What a reader sees of it: all but where it stands among the pages. */
const seen = ({ frameIndex: _frame, pageIndex: _page, source: { page: _own, ...source }, ...rest }: ShownPage): string =>
  JSON.stringify({ ...rest, source });

const place = ({ frameIndex, pageIndex }: ShownPage): string => `${frameIndex}:${pageIndex}`;

/**
 * Whether nothing is to be told. With `rebuilt` the model is another one than `was` came from,
 * as after a reload: a page that only moved among the pages is then still the same.
 */
export function samePage(was: ShownPage | null, is: ShownPage | null, rebuilt: boolean): boolean {
  if (!was || !is) return was === is;
  return seen(was) === seen(is) && (rebuilt || place(was) === place(is));
}
