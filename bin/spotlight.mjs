import { execFile } from 'node:child_process';

/** Asks the program where two pages differ, and remembers its answers by the bytes compared. */
export function spotRunner(spotlight) {
  const spotAnswers = new Map();
  return (beforePdf, beforePage, afterPdf, afterPage, key) => {
    const known = spotAnswers.get(key);
    if (known) return known;
    const args = ['regions', beforePdf, beforePage, beforePage, afterPdf, afterPage, afterPage].map(String);
    const [program, first] = /\.py$/i.test(spotlight) ? ['python3', ['-I', spotlight]]
      : /\.m?js$/i.test(spotlight) ? [process.execPath, [spotlight]] : [spotlight, []];
    const answer = new Promise((done) => {
      execFile(program, [...first, ...args], { timeout: 60000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
        try {
          done(error ? null : JSON.parse(stdout));
        } catch {
          done(null);
        }
      });
    });
    spotAnswers.set(key, answer);
    // A bounded memory, and no memory of a failure.
    void answer.then((value) => { if (value === null) spotAnswers.delete(key); });
    if (spotAnswers.size > 400) spotAnswers.delete(spotAnswers.keys().next().value);
    return answer;
  };
}
