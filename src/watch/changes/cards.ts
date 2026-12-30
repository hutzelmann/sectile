/* What the comparison draws on a card and on the map: a word, a strip and a colour per change. */
import type { Decoration, Target } from '../../viewer/extension.js';
import type { ChangeStatus } from '../logic/status.js';
import type { ChangesState } from './state.js';

export const WORDS: Record<Exclude<ChangeStatus, 'same'>, string> = { changed: 'changed', added: 'new', moved: 'moved' };
const TITLES: Record<Exclude<ChangeStatus, 'same'>, string> = {
  changed: 'Changed against the earlier version',
  added: 'New: not in the earlier version',
  moved: 'Moved: stood elsewhere in the earlier version',
};

/** The change a card or a box of the map says; null where it says none. */
function flagOf(state: ChangesState, target: Target): Exclude<ChangeStatus, 'same'> | null {
  if (target.kind !== 'slide' || !state.showFlags) return null;
  const status = state.diff!.status[target.frame.index];
  return status && status !== 'same' ? status : null;
}

export function decorate(state: ChangesState, target: Target): Decoration | null {
  const change = flagOf(state, target);
  return change && {
    data: { change },
    pieces: [{
      at: 'caption', class: `chip ${change}`, text: WORDS[change], label: WORDS[change], title: TITLES[change],
      data: { testid: 'change-chip' },
    }],
  };
}

export function mapColour(state: ChangesState, target: Target): string | null {
  const change = flagOf(state, target);
  return change && `var(--sectile-change-${change})`;
}
