// What the page knows of the PDFs it was given: in memory only, gone with the page.
import { LECTURE_KINDS, shelve } from './sectile.js';

/** @typedef {{ id: number, file: File, name: string, size: number, modified: number,
 *   key: string | null, url: string | null, pages: number | null,
 *   cover: HTMLCanvasElement | null, probed: boolean, done: Promise<void>, settle: () => void,
 *   problem: null | 'password' | 'damaged' | 'unreadable', place: object | null }} Entry */
export const state = { entries: [], open: null, view: 'empty', refused: [], removed: null, sections: new Map() };

export const urlOf = (entry) => (entry.url ??= URL.createObjectURL(entry.file));

export const entryById = (id) => state.entries.find((entry) => entry.id === id);
export const canOpen = (entry) => entry !== undefined && entry.problem === null;

/** The entries in the order the list shows them, by shelf. */
export function shelves() {
  const byName = new Map(state.entries.map((entry) => [entry.name, entry]));
  return shelve(state.entries.map(({ name }) => ({ name })), LECTURE_KINDS).map((shelf) => ({
    ...shelf, entries: shelf.entries.map(({ name, label }) => ({ entry: byName.get(name), label })),
  }));
}
