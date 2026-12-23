// Which PDF of the watched folder was built last.
import { getJson } from './util.js';

/** Name of the PDF built last, or null when the folder holds none. */
export async function latest(watch) {
  try {
    const listing = await getJson(`${watch.api}files`);
    listing.files.sort((a, b) => b.time - a.time || (a.name < b.name ? -1 : 1));
    return listing.files[0]?.name ?? null;
  } catch {
    return null;
  }
}
