export interface OutgoingEdge {
  toNode: string;
  linkIndex: number;
}

interface HeapItem {
  node: string;
  dist: number;
}

function pushHeap(heap: HeapItem[], item: HeapItem): void {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent]!.dist <= heap[i]!.dist) break;
    const tmp = heap[parent]!;
    heap[parent] = heap[i]!;
    heap[i] = tmp;
    i = parent;
  }
}

function popHeap(heap: HeapItem[]): HeapItem | undefined {
  if (heap.length === 0) return undefined;
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let i = 0;
    const len = heap.length;
    while (true) {
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      let smallest = i;
      if (left < len && heap[left]!.dist < heap[smallest]!.dist) smallest = left;
      if (right < len && heap[right]!.dist < heap[smallest]!.dist) smallest = right;
      if (smallest === i) break;
      const tmp = heap[i]!;
      heap[i] = heap[smallest]!;
      heap[smallest] = tmp;
      i = smallest;
    }
  }
  return top;
}

/**
 * Computes minimum-cost directed path from origin to destination using Dijkstra.
 * Returns ordered link indices, or null if destination is unreachable.
 */
export function findShortestPath(
  adjacency: Map<string, OutgoingEdge[]>,
  linkCosts: readonly number[],
  origin: string,
  destination: string
): number[] | null {
  if (origin === destination) return [];

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevLink = new Map<string, number>();
  const visited = new Set<string>();
  const heap: HeapItem[] = [];

  dist.set(origin, 0);
  pushHeap(heap, { node: origin, dist: 0 });

  while (heap.length > 0) {
    const current = popHeap(heap);
    if (!current) break;
    if (visited.has(current.node)) continue;
    visited.add(current.node);

    if (current.node === destination) break;

    const edges = adjacency.get(current.node);
    if (!edges) continue;

    for (const edge of edges) {
      if (visited.has(edge.toNode)) continue;
      const cost = linkCosts[edge.linkIndex] ?? Infinity;
      const alt = current.dist + cost;
      const best = dist.get(edge.toNode) ?? Infinity;
      if (alt < best) {
        dist.set(edge.toNode, alt);
        prevNode.set(edge.toNode, current.node);
        prevLink.set(edge.toNode, edge.linkIndex);
        pushHeap(heap, { node: edge.toNode, dist: alt });
      }
    }
  }

  if (!prevLink.has(destination)) return null;

  const path: number[] = [];
  let cursor = destination;
  while (cursor !== origin) {
    const linkIdx = prevLink.get(cursor);
    const parent = prevNode.get(cursor);
    if (linkIdx === undefined || parent === undefined) return null;
    path.push(linkIdx);
    cursor = parent;
  }
  path.reverse();
  return path;
}
