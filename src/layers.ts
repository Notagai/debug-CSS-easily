interface Layer {
  name: string;
  rank: number;
  parent: Layer | null;
  namedChildren: Map<string, Layer>;
  count: number;
}

export class Layers {
  private readonly root: Layer = {
    name: "", rank: 0, parent: null, namedChildren: new Map(), count: 0,
  };

  register(name: string, parent = this.root): Layer {
    if (!name) return this.createChild(parent, "(anonymous " + (parent.count + 1) + ")");
    let current = parent;
    for (const part of name.split(".")) {
      let child = current.namedChildren.get(part);
      if (!child) {
        child = this.createChild(current, part);
        current.namedChildren.set(part, child);
      }
      current = child;
    }
    return current;
  }

  describe(layer = this.root) {
    const path: string[] = [];
    const ranks: number[] = [];
    for (let current: Layer | null = layer; current?.parent; current = current.parent) {
      path.unshift(current.name);
      ranks.unshift(current.rank);
    }
    return { path, ranks };
  }

  private createChild(parent: Layer, name: string): Layer {
    return { name, rank: parent.count++, parent, namedChildren: new Map(), count: 0 };
  }
}

export function compareLayerOrder(a: readonly number[], b: readonly number[]): number {
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    // Rules directly in a layer outrank its sublayers for normal declarations.
    if (a[index] === undefined) return 1;
    if (b[index] === undefined) return -1;
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}
