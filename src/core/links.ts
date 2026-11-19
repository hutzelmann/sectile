/**
 * Which slide links to which. Built from the link annotations of the PDF; a link within one
 * slide (between its overlay steps, or to itself) is no relation and is left out.
 */
export class LinkGraph {
  #out = new Map<number, Set<number>>();
  #in = new Map<number, Set<number>>();
  #count = 0;

  /** Records that frame `from` links to frame `to`. Returns true when that was new. */
  add(from: number, to: number): boolean {
    if (from === to) return false;
    let targets = this.#out.get(from);
    if (!targets) this.#out.set(from, (targets = new Set()));
    if (targets.has(to)) return false;
    targets.add(to);
    let sources = this.#in.get(to);
    if (!sources) this.#in.set(to, (sources = new Set()));
    sources.add(from);
    this.#count++;
    return true;
  }

  /** Number of distinct links between two different frames. */
  get size(): number {
    return this.#count;
  }

  /** Every link as a pair of frames, source first. */
  edges(): [number, number][] {
    const edges: [number, number][] = [];
    for (const [from, targets] of this.#out) for (const to of targets) edges.push([from, to]);
    return edges;
  }

  /** Frames that this frame links to, in document order. */
  targets(frame: number): number[] {
    return [...(this.#out.get(frame) ?? [])].sort((a, b) => a - b);
  }

  /** Frames that link to this frame, in document order. */
  sources(frame: number): number[] {
    return [...(this.#in.get(frame) ?? [])].sort((a, b) => a - b);
  }

  /**
   * The relations of a set of frames to the rest of the deck: `to` are frames that one of
   * them links to, `from` frames that link to one of them. Frames of the set itself are in
   * neither. `arcs` lists every single link that leaves or enters the set.
   */
  related(selected: ReadonlySet<number>): Relations {
    const to = new Set<number>();
    const from = new Set<number>();
    const arcs: Arc[] = [];
    for (const frame of selected) {
      for (const target of this.#out.get(frame) ?? []) {
        if (selected.has(target)) continue;
        to.add(target);
        arcs.push({ from: frame, to: target, outgoing: true });
      }
      for (const source of this.#in.get(frame) ?? []) {
        if (selected.has(source)) continue;
        from.add(source);
        arcs.push({ from: source, to: frame, outgoing: false });
      }
    }
    return { to, from, arcs };
  }
}

export interface Arc {
  from: number;
  to: number;
  /** True when the link leaves the selection, false when it enters it. */
  outgoing: boolean;
}

export interface Relations {
  to: Set<number>;
  from: Set<number>;
  arcs: Arc[];
}

export const NO_RELATIONS: Relations = { to: new Set(), from: new Set(), arcs: [] };
