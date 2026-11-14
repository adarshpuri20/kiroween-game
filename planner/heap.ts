// Binary min-heap ordered by (distanceMm, junctionId). Deterministic on ties.

export type HeapItem = { distanceMm: number; junctionId: number };

function less(a: HeapItem, b: HeapItem): boolean {
  return a.distanceMm < b.distanceMm || (a.distanceMm === b.distanceMm && a.junctionId < b.junctionId);
}

export class MinHeap {
  private readonly items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapItem): void {
    const items = this.items;
    let i = items.length;
    items.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const p = items[parent] as HeapItem;
      if (!less(item, p)) break;
      items[i] = p;
      i = parent;
    }
    items[i] = item;
  }

  pop(): HeapItem | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (top === undefined || last === undefined) return top;
    if (items.length === 0) return top;
    let i = 0;
    const n = items.length;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= n) break;
      const right = child + 1;
      if (right < n && less(items[right] as HeapItem, items[child] as HeapItem)) child = right;
      const c = items[child] as HeapItem;
      if (!less(c, last)) break;
      items[i] = c;
      i = child;
    }
    items[i] = last;
    return top;
  }
}
