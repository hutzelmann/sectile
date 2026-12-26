// The second line of the web page's footer, after "Free and open source.": what web/build.mjs
// puts where the page has <!--source-->. Every address comes from the `repository` of
// package.json, so that a fork leads to its own.

const escaped = (text) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The https address of the repository, or '' where package.json names none. */
function repositoryOf({ repository }) {
  const given = typeof repository === 'string' ? repository : repository?.url;
  const url = String(given ?? '').replace(/^git\+/, '').replace(/\.git$/, '');
  return /^https:\/\/[^\s"<>]+$/.test(url) ? url : '';
}

/** A link that opens a new tab: in the same one the reader would lose the PDFs. */
const link = (href, words, more = '') =>
  `<a href="${escaped(href)}" target="_blank" rel="noopener noreferrer"${more}>${words}<span class="unseen"> (opens in a new tab)</span></a>`;

/** `commit`: the short hash the page is built from, or ''. */
export function footerLinks(pkg, commit) {
  const version = escaped(pkg.version);
  const build = `title="Version ${version}${commit ? ` (${escaped(commit)})` : ''}" data-testid="version"`;
  const url = repositoryOf(pkg);
  if (!url) return `<span ${build}>Version ${version}</span>`;
  // Of the build and nothing else: nothing of the reader goes into a report.
  const report = `\n\nsectile ${pkg.version}${commit ? `, commit ${commit}` : ''}`;
  return [
    link(url, 'See the code'),
    link(`${url}/issues/new?body=${encodeURIComponent(report)}`, 'Report a problem'),
    link(`${url}/blob/HEAD/CHANGELOG.md`, `What's new in ${version}`, ` ${build}`),
  ].join('\n        ');
}
