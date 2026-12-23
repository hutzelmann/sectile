import { describe, expect, it } from 'vitest';
import { lightboxStyles } from '../../src/viewer/lightbox/lightbox.styles.js';
import { viewerStyles } from '../../src/viewer/viewer.styles.js';

// The order of the rules is the cascade. Moving rules between files must not change the text;
// update the snapshot with `npx vitest run -u styles` where a change of styles is meant.
const text = (styles: readonly { cssText: string }[]) => styles.map((sheet) => sheet.cssText).join(' ').replace(/\s+/g, ' ').trim();

describe('styles', () => {
  it('of the viewer', () => expect(text(viewerStyles)).toMatchSnapshot());
  it('of the lightbox', () => expect(text(lightboxStyles)).toMatchSnapshot());
});
