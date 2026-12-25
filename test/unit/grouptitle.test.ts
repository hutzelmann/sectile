import { describe, expect, it } from 'vitest';
import { groupTitle, titleLike, titleOfNames, type TitledPdf } from '../../src/core/grouptitle.js';

const line = (text: string, size = 0.04) => ({ text, size });
const pdf = (name: string, lines: { text: string; size: number }[], more: Partial<TitledPdf> = {}): TitledPdf =>
  ({ name, metaTitle: null, firstTitle: lines[0]?.text ?? null, lines, ...more });

describe('what can be a title', () => {
  it('is no person, institution, date, address or part', () => {
    for (const text of ['Prof. Dr. A. Example', 'University of Somewhere', 'Lehrstuhl für Beispiele', 'Winter 2025', 'WS 24/25', '12.10.2024',
      'someone@example.org', 'www.example.org', 'Chapter 1', 'Kapitel 3: Netze', '1. Introduction', '12', 'Page 3', 'A handout, page 1', 'Netze – Seite 12', '© Example', 'ab']) {
      expect(titleLike(text), text).toBe(false);
    }
    for (const text of ['Offshore Sailings in Practice', 'Obst-Anbau', 'Garden Design (GD-204)', 'Networks']) expect(titleLike(text), text).toBe(true);
  });
});

describe('the title of a group of PDFs', () => {
  it('is the name in quotation marks after a word such as lecture, in small shared lines', () => {
    const pdfs = [1, 2, 3].map((n) => pdf(`c${n}.pdf`, [line(`Topic ${n} of the day`, 0.08), line('Vorlesung „Gesunde Böden“, Prof. Dr. Beispiel', 0.02)]));
    expect(groupTitle(pdfs)).toEqual({ title: 'Gesunde Böden', by: 'pages' });
  });

  it('is the largest line the first pages share, also where its spacing differs', () => {
    const pdfs = [
      pdf('a1.pdf', [line('Offshore Sailings  in Practice', 0.07), line('Passages', 0.05), line('A. Example', 0.03)]),
      pdf('a2.pdf', [line('Offshore Sailings in Practice', 0.07), line('Memory', 0.05), line('A. Example', 0.03)]),
      pdf('a3.pdf', [line('Offshore Sailings in practice', 0.07), line('Files', 0.05), line('A. Example', 0.03)]),
    ];
    expect(groupTitle(pdfs)).toEqual({ title: 'Offshore Sailings in Practice', by: 'pages' });
  });

  it('is not a small line all share below larger titles, such as a name', () => {
    const pdfs = ['Passages', 'Memory'].map((topic, n) => pdf(`b${n}.pdf`, [line(topic, 0.08), line('Alex Example', 0.03)]));
    expect(groupTitle(pdfs, 'b')).toBeNull();
  });

  it('is the first-page title of an opening PDF', () => {
    const pdfs = [pdf('00_Welcome.pdf', [line('Garden Design', 0.08)]), pdf('01_Soil.pdf', [line('Soil', 0.08)]), pdf('02_Compost.pdf', [line('Composting', 0.08)])];
    expect(groupTitle(pdfs)).toEqual({ title: 'Garden Design', by: 'pages' });
    // Not where the first PDF is a chapter like the others.
    expect(groupTitle(pdfs.slice(1))).toBeNull();
  });

  it('is a metadata title all share, unless a program wrote it', () => {
    const with_ = (metaTitle: string) => ['x1.pdf', 'x2.pdf'].map((name, n) => pdf(name, [line(`Part ${n}`)], { metaTitle }));
    expect(groupTitle(with_('Distributed Systems'))).toEqual({ title: 'Distributed Systems', by: 'metadata' });
    for (const title of ['PowerPoint Presentation', 'PowerPoint-Präsentation', 'Slide 1', 'Microsoft Word - notes.docx', 'slides.pptx', 'x1', 'Untitled']) {
      expect(groupTitle(with_(title)), title).toBeNull();
    }
  });

  it('is what the file names share, without a word for a part, and else nothing', () => {
    expect(titleOfNames('Botany Chapter')).toBe('Botany');
    expect(titleOfNames('Obst-Anbau_Kapitel')).toBe('Obst-Anbau');
    expect(titleOfNames('Module')).toBe('Module');
    expect(titleOfNames('Chapter')).toBeNull();
    expect(titleOfNames('7')).toBeNull();
    const pdfs = [pdf('n1.pdf', [line('One')]), pdf('n2.pdf', [line('Two')])];
    expect(groupTitle(pdfs, 'Networks Part')).toEqual({ title: 'Networks', by: 'names' });
    expect(groupTitle(pdfs, null)).toBeNull();
  });
});
