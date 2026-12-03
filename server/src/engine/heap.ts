export interface HeapItem {
  heapIdx: number;
}

/**
 * Binary heap that maintains each element's array index (`heapIdx`)
 * so arbitrary deletions via `removeAt(item.heapIdx)` run in O(log n).
 *
 * `compare(a, b)` must return < 0 when `a` has higher priority than `b`.
 */
export class IndexedHeap<T extends HeapItem> {
  private data: T[] = [];

  constructor(private readonly compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.data.length;
  }

  peek(): T | undefined {
    return this.data[0];
  }

  items(): readonly T[] {
    return this.data;
  }

  push(item: T): void {
    const idx = this.data.length;
    item.heapIdx = idx;
    this.data.push(item);
    this.siftUp(idx);
  }

  pop(): T | undefined {
    const len = this.data.length;
    if (len === 0) return undefined;

    const root = this.data[0];
    const last = this.data.pop()!;
    root.heapIdx = -1;

    if (len > 1) {
      this.data[0] = last;
      last.heapIdx = 0;
      this.siftDown(0);
    }

    return root;
  }

  removeAt(idx: number): T | undefined {
    const len = this.data.length;
    if (idx < 0 || idx >= len) return undefined;

    const removed = this.data[idx];
    const last = this.data.pop()!;
    removed.heapIdx = -1;

    if (idx < len - 1) {
      this.data[idx] = last;
      last.heapIdx = idx;
      const movedUp = this.siftUp(idx);
      if (!movedUp) {
        this.siftDown(idx);
      }
    }

    return removed;
  }

  clear(): void {
    for (const item of this.data) {
      item.heapIdx = -1;
    }
    this.data.length = 0;
  }

  private siftUp(idx: number): boolean {
    let cur = idx;
    let moved = false;
    const item = this.data[cur];

    while (cur > 0) {
      const parentIdx = (cur - 1) >> 1;
      const parent = this.data[parentIdx];
      if (this.compare(item, parent) >= 0) break;

      this.data[cur] = parent;
      parent.heapIdx = cur;
      cur = parentIdx;
      moved = true;
    }

    this.data[cur] = item;
    item.heapIdx = cur;
    return moved;
  }

  private siftDown(idx: number): void {
    let cur = idx;
    const len = this.data.length;
    const item = this.data[cur];

    while (true) {
      const leftIdx = (cur << 1) + 1;
      if (leftIdx >= len) break;

      const rightIdx = leftIdx + 1;
      let bestIdx = leftIdx;

      if (rightIdx < len && this.compare(this.data[rightIdx], this.data[leftIdx]) < 0) {
        bestIdx = rightIdx;
      }

      const bestChild = this.data[bestIdx];
      if (this.compare(bestChild, item) >= 0) break;

      this.data[cur] = bestChild;
      bestChild.heapIdx = cur;
      cur = bestIdx;
    }

    this.data[cur] = item;
    item.heapIdx = cur;
  }
}
