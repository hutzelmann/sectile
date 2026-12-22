export const HASH_LIMIT: number;
export function looksLikePdf(head: Uint8Array): boolean;
export function uniqueName(name: string, taken: Iterable<string>): string;
export interface Candidate { name: string; size: number; key: string | null; pdf: boolean; fromFolder: boolean }
export interface Known { name: string; key: string | null }
export type Refusal = { name: string; reason: 'not-pdf' | 'duplicate' };
export function intake(known: readonly Known[], candidates: readonly Candidate[]):
  { accepted: { index: number; name: string }[]; refused: Refusal[]; ignored: number };
export type Problem = 'password' | 'damaged' | 'unreadable';
export function problemText(problem: Problem): string;
export function intakeNote(added: number, refused: readonly Refusal[], ignored: number): string;
export function cardName(label: string, pages: number | null, size: string): string;
export interface Choice { name: string; label: string; shelf: string }
export function choiceTexts(choices: readonly Choice[]): string[];
