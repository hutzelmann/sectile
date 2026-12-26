import { describe, expect, it } from 'vitest';
import { footerLinks } from '../../scripts/footer.mjs';

const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((found) => found[1]);

describe('the footer of the web page', () => {
  const fork = { version: '1.2.3', repository: { type: 'git', url: 'git+https://example.org/someone/fork.git' } };

  it('leads to the repository package.json names, a report holding version and commit alone', () => {
    const [code, report, changes] = hrefs(footerLinks(fork, 'abc1234'));
    expect(code).toBe('https://example.org/someone/fork');
    expect(changes).toBe('https://example.org/someone/fork/blob/HEAD/CHANGELOG.md');
    const address = new URL(report!);
    expect(address.pathname).toBe('/someone/fork/issues/new');
    expect([...address.searchParams]).toEqual([['body', '\n\nsectile 1.2.3, commit abc1234']]);
  });

  it('opens every link in a new tab and says so', () => {
    const html = footerLinks(fork, 'abc1234');
    expect(html.match(/target="_blank" rel="noopener noreferrer"/g)).toHaveLength(3);
    expect(html.match(/\(opens in a new tab\)/g)).toHaveLength(3);
  });

  it('has the commit in the tooltip alone, and none where it is not known', () => {
    expect(footerLinks(fork, 'abc1234')).toContain('title="Version 1.2.3 (abc1234)"');
    expect(footerLinks(fork, '')).toContain('title="Version 1.2.3"');
    expect(decodeURIComponent(hrefs(footerLinks(fork, ''))[1]!)).toMatch(/sectile 1\.2\.3$/);
  });

  it('has the version and no link without a repository', () => {
    for (const repository of [undefined, 'git@example.org:someone/fork.git']) {
      const html = footerLinks({ version: '1.2.3', repository }, 'abc1234');
      expect(html).not.toContain('<a ');
      expect(html).toContain('>Version 1.2.3</span>');
    }
  });
});
