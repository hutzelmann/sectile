/**
 * Frame tags: the record `SectileTags` in a PDF's document information. A JSON object
 *
 *   {"version": 1,
 *    "tags":  {"exam": {"label": "Exam", "axis": "task", "description": "…"}},
 *    "pages": {"7:23": ["task", "exam"]}}
 *
 * `tags` lists the deck's tags in order, `pages` the tags of each page label. The format is
 * described in full in the README ("Frame tags"); sectile only reads it. Fields this reader does
 * not know (`badge`, `internal`, later ones) are ignored.
 */

export interface Tag {
  /** The key, as in `#key`: lower case. */
  key: string;
  /** The human-readable name. The key when the record gives none. */
  label: string;
  /** The group the tag belongs to, or null. */
  axis: string | null;
  description: string | null;
}

export interface TagRecord {
  /** The tags used on some page, in the order of the record; undeclared ones last. */
  tags: Tag[];
  /** Tag keys by page label, in the order of `tags`. */
  byLabel: Map<string, string[]>;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

/**
 * Parses the record. Returns null for no record, for invalid JSON, another version or a value
 * that is no object; an entry of the wrong shape inside a valid record is skipped.
 */
export function parseTagRecord(json: string | null | undefined): TagRecord | null {
  if (typeof json !== 'string') return null;
  let record: unknown;
  try {
    record = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(record) || record.version !== 1) return null;

  const declared = new Map<string, Tag>();
  if (isObject(record.tags)) {
    for (const [rawKey, entry] of Object.entries(record.tags)) {
      const key = rawKey.trim().toLowerCase();
      if (key === '' || declared.has(key)) continue;
      const fields = isObject(entry) ? entry : {};
      declared.set(key, {
        key,
        label: text(fields.label) ?? key,
        axis: text(fields.axis),
        description: text(fields.description),
      });
    }
  }

  const used = new Map<string, string[]>();
  const undeclared = new Map<string, Tag>();
  if (isObject(record.pages)) {
    for (const [label, keys] of Object.entries(record.pages)) {
      if (!Array.isArray(keys)) continue;
      const list: string[] = [];
      for (const value of keys) {
        if (typeof value !== 'string') continue;
        const key = value.trim().toLowerCase();
        if (key === '' || list.includes(key)) continue;
        if (!declared.has(key) && !undeclared.has(key)) {
          undeclared.set(key, { key, label: key, axis: null, description: null });
        }
        list.push(key);
      }
      if (list.length > 0) used.set(label, list);
    }
  }

  const inUse = new Set([...used.values()].flat());
  const tags = [...declared.values(), ...undeclared.values()].filter((tag) => inUse.has(tag.key));
  const order = new Map(tags.map((tag, i) => [tag.key, i]));
  const byLabel = new Map<string, string[]>();
  for (const [label, list] of used) byLabel.set(label, list.sort((a, b) => order.get(a)! - order.get(b)!));
  return { tags, byLabel };
}

/** The two variants of a tag's colour, as `#rrggbb`. */
export interface TagColor {
  hue: number;
  tier: 0 | 1;
  light: string;
  dark: string;
}

/**
 * OKLCH lightness (two tiers) and chroma of tag colours: dark enough on the light surfaces,
 * light enough on the dark ones. The tier separates tags whose hues happen to lie close.
 */
export const TAG_LIGHT = { l: [0.46, 0.58], c: 0.15 } as const;
export const TAG_DARK = { l: [0.7, 0.84], c: 0.13 } as const;

/**
 * The start value of the hash. FNV-1a's own offset basis gives `exam`, `homework` and `example`
 * nearly one hue; this one, found by a search over start values, keeps the tags a course is
 * likely to use (task, exam, homework, example, grapnel, core, extra, tool) at least 38 degrees
 * apart. It is a constant: a key has the same colour in every deck.
 */
const HASH_START = 0x811d00d5;

/** FNV-1a over the UTF-8 bytes of a key, mixed (MurmurHash3's finalizer) so short keys spread. */
function hashKey(key: string): number {
  let hash = HASH_START;
  for (const byte of new TextEncoder().encode(key)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The hue (0 to 359) and lightness tier (0 or 1) of a tag, from its key alone. */
export function tagHue(key: string): { hue: number; tier: 0 | 1 } {
  const hash = hashKey(key);
  return { hue: hash % 360, tier: ((hash >>> 16) & 1) as 0 | 1 };
}

/** Linear sRGB of an OKLCH colour (Björn Ottosson's OKLab). Components may leave 0..1. */
export function oklchToLinearSrgb(l: number, c: number, hue: number): [number, number, number] {
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  const l1 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m1 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s1 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l1 - 3.3077115913 * m1 + 0.2309699292 * s1,
    -1.2684380046 * l1 + 2.6097574011 * m1 - 0.3413193965 * s1,
    -0.0041960863 * l1 - 0.7034186147 * m1 + 1.707614701 * s1,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -1e-6 && v <= 1 + 1e-6);
const encode = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
};

/** An OKLCH colour as `#rrggbb`, its chroma reduced until it fits sRGB. */
export function oklchToHex(l: number, c: number, hue: number): string {
  let chroma = c;
  if (!inGamut(oklchToLinearSrgb(l, chroma, hue))) {
    let low = 0;
    let high = c;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (inGamut(oklchToLinearSrgb(l, mid, hue))) low = mid;
      else high = mid;
    }
    chroma = low;
  }
  return `#${oklchToLinearSrgb(l, chroma, hue).map((v) => Math.round(encode(v) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** The colour of a tag, from its key alone: the same in every deck and on every load. */
export function tagColor(key: string): TagColor {
  const { hue, tier } = tagHue(key);
  return {
    hue, tier, light: oklchToHex(TAG_LIGHT.l[tier], TAG_LIGHT.c, hue), dark: oklchToHex(TAG_DARK.l[tier], TAG_DARK.c, hue),
  };
}
