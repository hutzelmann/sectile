// What a test's page hands the comparison: the recorded difftych result of the two PDFs, which
// the test serves (see `serveRecorded` in extensions.ts). Without one the comparison fails.
const name = (url) => new URL(url).pathname.split('/').pop();

export const recorded = async ({ url, base }) => {
  const answer = await fetch(`recorded-difftych?before=${name(base)}&after=${name(url)}`);
  return answer.json();
};
