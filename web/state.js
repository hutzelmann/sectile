// What the page knows of the PDFs it was given: in memory only, gone with the page.
import { lecturesOf } from './collection.js';
import { headed } from './headings.js';

/** @typedef {{ id: number, file: File, name: string, size: number, modified: number,
 *   key: string | null, url: string | null, pages: number | null,
 *   cover: HTMLCanvasElement | null, heading: object | null, probed: boolean, done: Promise<void>, settle: () => void,
 *   problem: null | 'password' | 'damaged' | 'unreadable', place: object | null }} Entry */
export const state = {
  entries: [], open: null, view: 'empty', refused: [], removed: null, sections: new Map(),
  // The last sections file that speaks of several PDFs.
  lectureFile: null,
  // What the visitor separated (keys of lectures) and combined (keys of shelves).
  apart: new Set(), joined: new Set(),
  // The groups the visitor arranged: { key, title, typed, apart, members: [{ id, title }] }; and the PDFs they took out of every group.
  pinned: [], alone: new Set(),
  // A prompt was copied and its answer has not come; what an answer brought, until kept or undone.
  asked: false, proposal: null,
};

export const urlOf = (entry) => (entry.url ??= URL.createObjectURL(entry.file));

export const entryById = (id) => state.entries.find((entry) => entry.id === id);
export const canOpen = (entry) => entry !== undefined && entry.problem === null;

/** The blocks of the list in order, lectures and shelves, each with its name and its entries. */
export function blocks() {
  return lecturesOf(state.entries, { apart: state.apart, joined: state.joined, sections: state.lectureFile, pinned: state.pinned, alone: state.alone }).map((block) => (block.kind === 'lecture'
    ? { ...headed(block, state.sections), key: block.lecture.key, name: block.lecture.title ?? block.shelf?.name ?? (block.entries.length === 1 ? '1 PDF' : `${block.entries.length} PDFs`) }
    : block));
}

/** The lecture of this key that is shown as one, with all its PDFs readable. */
export const lectureByKey = (key) => blocks().find((block) => block.kind === 'lecture' && block.key === key && block.combined);
