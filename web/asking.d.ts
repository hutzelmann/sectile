export type AskedFor = 'both' | 'sections' | 'groups' | null;
export function askFor(list: { pdfs: number; lacking: number; one: boolean; groups: number; alone: boolean }): AskedFor;
export const ASK_WORDS: Record<'both' | 'sections' | 'groups', string>;
export function groupsPrompt(pdfs: readonly { name: string; pages: number; title?: string | null; words?: string | null }[]): string;
