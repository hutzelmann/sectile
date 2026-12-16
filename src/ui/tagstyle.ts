import { tagColor } from '../core/tags.js';

/** The part of a key that may stand in a custom property name. */
export function tagPropertyName(key: string): string {
  return `--sectile-tag-${key.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
}

/**
 * The colour of a tag as the declaration `--_tag:…` for a chip, list entry or edge segment:
 * derived from its key in light and dark, unless the host page sets `--sectile-tag-<key>`.
 */
export function tagStyle(key: string): string {
  const { light, dark } = tagColor(key);
  return `--_tag:var(${tagPropertyName(key)}, light-dark(${light}, ${dark}))`;
}
