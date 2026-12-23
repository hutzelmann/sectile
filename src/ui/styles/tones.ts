import { css } from 'lit';

/** The tone classes, which name a colour for what stands in them. */
export const tones = css`
  .tone-neutral { --_tone: var(--_tone-neutral); }
  .tone-info { --_tone: var(--_tone-info); }
  .tone-success { --_tone: var(--_tone-success); }
  .tone-warning { --_tone: var(--_tone-warning); }
  .tone-error { --_tone: var(--_tone-error); }
`;
