// The command line of `sectile watch`: its help text and the options it reads.

export const WATCH_USAGE = `Usage: sectile watch <folder-or-pdf> [--port N] [--base <folder>] [--keep N] [--quiet <ms>] [--merge <s>] [--done <file>] [--busy <file>] [--difftych <program>] [--compare-limit <s>] [--spotlight <program>] [--kinds <list>] [--title <name>] [--open]

Serves the viewer for the PDFs of a folder on http://127.0.0.1:<port>/ and updates open
pages when a PDF is rebuilt. Pages that changed are flagged against an earlier state:
the previous build (default), the start of the session, or a state you pinned.

  --port N         port to listen on (default 4178; 0: a free one)
  --base <folder>  also compare with the PDFs of the same name in this folder
  --keep N         builds kept per PDF besides the start and a pinned one (default 8)
  --quiet <ms>     how long a whole PDF must be unchanged before it is taken up
                   (default 500)
  --merge <s>      a state that follows the one before within this time belongs to the
                   same build and takes its place (default 3; 0: every state counts)
  --done <file>    a file the build writes last, with {name} for the PDF's name without
                   ".pdf". A PDF newer than it is still being built and is not taken up.
                   For latexmk: --done '<auxdir>/{name}.fdb_latexmk'
  --busy <file>    a file that exists while a build runs, with {name} as above. While it
                   exists the PDF is not taken up.
  --difftych <program>
                   the program difftych, which compares two builds (default: the one the
                   environment variable SECTILE_DIFFTYCH names, else "difftych" in PATH).
                   Without it changed pages are not flagged.
  --compare-limit <s>
                   the most seconds one comparison may take (default 60)
  --spotlight <program>
                   a program that finds where two pages differ. Before and After of a
                   changed page then dim everything else. It is called as
                     <program> regions <before.pdf> <page> <page> <after.pdf> <page> <page>
                   (pages from 1) and prints JSON: per side "before" and "after" the "notes"
                   and one entry in "pages" with "boxes" and "moved" (left, top, right,
                   bottom in points from the top left), "mostly" and "extra".
                   A ".py" file is run with python3 -I, a ".js" or ".mjs" file with node.
  --kinds <list>   order of the kinds on a shelf, comma-separated (default:
                   alphabetical). "lecture" stands for
                   presentation,handout,slides,notes,sheets,exercises,solutions
  --title <name>   name of the list (default: the git repository that holds the folder,
                   else the folder's name)
  --open           open the page in the browser

The list of a folder puts its PDFs on shelves, one per prefix of their names that they
share: crs-handout.pdf and crs-sheets.pdf go on the shelf "crs" as handout and sheets.
A shelf is named by the Keywords of its PDFs, or else by the prefix.

The earlier states are copies in a temporary folder. They are deleted when the server
stops. Nothing is written into the watched folder or the base folder.`;

/** Options that take a text, and what one is told when it is missing. */
const TEXTS = {
  '--difftych': ['difftych', 'a program'],
  '--spotlight': ['spotlight', 'a program'],
  '--done': ['done', 'a file name'],
  '--busy': ['busy', 'a file name'],
  '--kinds': ['kinds', 'a list of kinds'],
  '--title': ['title', 'a name'],
  '--base': ['base', 'a folder'],
};

/** Options that take a number: what it is called, the least one, and whether it is whole. */
const NUMBERS = {
  '--port': ['port', 0, true],
  '--keep': ['keep', 1, true],
  '--quiet': ['quiet', 1, true],
  '--merge': ['merge', 0, false],
  '--compare-limit': ['compareLimit', 1, true],
};

function numberOf(option, value, fail) {
  const [, least, whole] = NUMBERS[option];
  const n = value === undefined || value.trim() === '' ? NaN : Number(value);
  if (!(n >= least) || !Number.isFinite(n) || (whole && !Number.isInteger(n))) {
    fail(`${option} needs ${whole ? 'a whole number' : 'a number of seconds'}`);
  }
  return n;
}

/** The target, the options and the flags of the arguments; `fail` ends the program. */
export function parseWatchArgs(args, fail) {
  const parsed = { target: null, open: false, help: false, options: { base: null, done: null, busy: null, difftych: null, spotlight: null, kinds: null, title: null } };
  for (let i = 0; i < args.length && !parsed.help; i++) {
    const arg = args[i];
    if (Object.hasOwn(NUMBERS, arg)) parsed.options[NUMBERS[arg][0]] = numberOf(arg, args[++i], fail);
    else if (Object.hasOwn(TEXTS, arg)) parsed.options[TEXTS[arg][0]] = args[++i] ?? fail(`${arg} needs ${TEXTS[arg][1]}`);
    else if (arg === '--open') parsed.open = true;
    else if (arg === '-h' || arg === '--help') parsed.help = true;
    else if (arg.startsWith('-')) fail(`unknown option ${arg}\n\n${WATCH_USAGE}`);
    else if (parsed.target === null) parsed.target = arg;
    else fail(`only one folder or PDF can be watched\n\n${WATCH_USAGE}`);
  }
  return parsed;
}
