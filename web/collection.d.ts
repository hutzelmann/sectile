import type { Lecture } from '../src/core/lectures.js';
import type { RawOutlineItem } from '../src/core/model.js';
import type { PageTag } from '../src/core/pagetags.js';
import type { SectionsBlock, SectionsFile } from '../src/core/sections.js';
import type { Shelf } from '../src/core/shelves.js';

export const HASH_LIMIT: number;
export function looksLikePdf(head: Uint8Array): boolean;
export function looksLikeSections(head: Uint8Array): boolean;
export function stemOf(name: string): string;
export type KeptSections = ReadonlyMap<string, SectionsBlock>;
export function keepSections(kept: KeptSections, text: string):
  { kept: KeptSections; named: string[]; problem: string | null; lecture?: SectionsFile | null; bare?: string[]; tagged?: string[]; shown?: [string, boolean][] };
export function sectionsFor(kept: KeptSections, pdf: { name: string; pages: number; alone: boolean }):
  { items: RawOutlineItem[] } | { why: string } | null;
export function tagsFor(kept: KeptSections, pdf: { name: string; pages: number; alone: boolean }): PageTag[];
export function uniqueName(name: string, taken: Iterable<string>): string;
export interface Candidate { name: string; size: number; key: string | null; pdf: boolean; fromFolder: boolean; sections?: boolean }
export interface Known { name: string; key: string | null }
export type Refusal = { name: string; reason: 'not-pdf' | 'duplicate'; of?: string };
export function intake(known: readonly Known[], candidates: readonly Candidate[]):
  { accepted: { index: number; name: string }[]; refused: Refusal[]; ignored: number; sections: Candidate[] };
export type Problem = 'password' | 'damaged' | 'unreadable';
export function problemText(problem: Problem): string;
export function intakeNote(added: number, refused: readonly Refusal[], ignored: number, unopened?: number, away?: boolean): string;
export function readyNote(total: number, read: number, unopened: number): string;
export function sectionsNote(named: readonly string[], present: readonly string[], bare?: readonly string[], tagged?: readonly string[]): string;
export function cardName(label: string, pages: number | null, size: string): string;
export interface Choice { name: string; label: string; shelf: string; tail?: boolean }
export function choiceTexts(choices: readonly Choice[]): string[];

export interface Listed { name: string; pages: number | null; cover: { width: number; height: number } | null; problem: Problem | null }
export interface Item<E extends Listed = Listed> { entry: E; label: string; read?: boolean }
export interface LectureBlock<E extends Listed = Listed> {
  kind: 'lecture';
  lecture: Omit<Lecture, 'by'> & { by: Lecture['by'] | 'own'; missing?: number };
  /** None for a group the visitor made that holds no PDF yet. */
  entries: Item<E>[];
}
/** `suggests`: the group its PDFs would be, to be taken with one press; with `joins` they continue the group of that key. */
export type ShelfBlock<E extends Listed = Listed> = Omit<Shelf, 'entries'> & { kind: 'shelf'; entries: Item<E>[]; suggests?: Lecture & { joins?: string } };
/** A group the visitor arranged: its PDFs by id, in order, each with what it is called in the group, and its number where it came with one. */
export interface Pinned { key: string; title: string | null; members: { id: number; title: string | null; key?: string }[] }
export interface Choices { sections?: SectionsFile | null; pinned?: readonly Pinned[]; titles?: ReadonlyMap<string, string> }
export function memberTitle(name: string): string;
export function namesAmong(names: readonly string[]): { title: string | null; titles: string[] };
export const COUNTED: RegExp;
export function lecturesOf<E extends Listed>(entries: readonly E[], choices?: Choices): (LectureBlock<E> | ShelfBlock<E>)[];
/** `name`: what the list calls the group, where it is drawn there. */
export function lectureNote(block: LectureBlock & { name?: string }, shown?: (entry: Listed['entry']) => number | null): string;
export interface KeptPlace { slide: string; fraction?: number; offset?: number }
export function placeIn(place: KeptPlace | null, was: number | null, pages: number | null): KeptPlace | null;
export function placeAmong(kept: { place: KeptPlace | null; parts: [string, string][] } | null | undefined, now: readonly [string, string][]): KeptPlace | null;
