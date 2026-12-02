/** Binary-heap A* pathfinder for RTS unit navigation. */
class MinHeap {
  constructor() { this.items = []; }
  push(value) {
    const a = this.items; a.push(value); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= value.f) break; a[i] = a[p]; i = p; }
    a[i] = value;
  }
  pop() {
    const a = this.items; if (!a.length) return null;
    const root = a[0], last = a.pop();
    if (a.length) { let i = 0; while (true) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].f < a[c].f) c++; if (a[c].f >= last.f) break; a[i] = a[c]; i = c; } a[i] = last; }
    return root;
  }
  get size() { return this.items.length; }
}

/** Bounded eight-direction A*. Caller supplies static terrain/building blockers. */
export function findPathAStar(start, goal, isWalkable, {
  mapSize = 1024, cellSize = 5, margin = 180, maxNodes = 5200, maxPath = 240
} = {}) {
  if (!start || !goal || typeof isWalkable !== 'function') return [];
  const half = mapSize / 2 - 5, toCell = value => Math.round(value / cellSize);
  const sx = toCell(start.x), sz = toCell(start.z), gx = toCell(goal.x), gz = toCell(goal.z);
  if (sx === gx && sz === gz) return [];
  const reach = Math.ceil(margin / cellSize);
  const minX = Math.max(Math.floor(-half / cellSize), Math.min(sx, gx) - reach);
  const maxX = Math.min(Math.floor(half / cellSize), Math.max(sx, gx) + reach);
  const minZ = Math.max(Math.floor(-half / cellSize), Math.min(sz, gz) - reach);
  const maxZ = Math.min(Math.floor(half / cellSize), Math.max(sz, gz) + reach);
  // Numeric cell IDs avoid allocating/parsing coordinate strings in the hot A* loop.
  const width = maxX - minX + 1;
  const key = (x, z) => (z - minZ) * width + (x - minX);
  const coords = index => ({ x: minX + (index % width), z: minZ + Math.floor(index / width) });
  const startKey = key(sx, sz);
  const heuristic = (x, z) => { const dx = Math.abs(gx - x), dz = Math.abs(gz - z); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
  const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
  const open = new MinHeap(); open.push({ key:startKey, x:sx, z:sz, g:0, f:heuristic(sx,sz) });
  const best = new Map([[startKey,0]]), came = new Map(), closed = new Set();
  const walk = (x,z) => x < minX || x > maxX || z < minZ || z > maxZ ? false : (x === sx && z === sz) || isWalkable(x * cellSize, z * cellSize);
  let visited = 0, end = -1;
  while (open.size && visited < maxNodes) {
    const current = open.pop(), currentKey = current.key;
    if (closed.has(currentKey)) continue;
    closed.add(currentKey); visited++;
    if (Math.hypot(current.x-gx,current.z-gz) <= 1) { end = currentKey; break; }
    for (const [dx,dz,cost] of dirs) {
      const nx=current.x+dx, nz=current.z+dz;
      if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;
      const nextKey=key(nx,nz);
      if (closed.has(nextKey) || !walk(nx,nz)) continue;
      if (dx && dz && (!walk(current.x+dx,current.z) || !walk(current.x,current.z+dz))) continue;
      const ng=current.g+cost;
      if (ng >= (best.get(nextKey) ?? Infinity)) continue;
      best.set(nextKey,ng); came.set(nextKey,currentKey); open.push({key:nextKey,x:nx,z:nz,g:ng,f:ng+heuristic(nx,nz)});
    }
  }
  if (end < 0) return [];
  const cells = []; let cursor = end, guard = 0;
  while (cursor !== undefined && guard++ < maxPath * 5) {
    const {x,z} = coords(cursor); cells.push({x:x*cellSize,z:z*cellSize});
    if (cursor === startKey) break;
    cursor = came.get(cursor);
  }
  cells.reverse();
  // Keep a short, collision-safe chain. Do not skip large groups of cells.
  return cells.slice(1, maxPath + 1);
}

export function movementProgress(previous, current, epsilon = 0.05) {
  if (!previous || !current) return false;
  return Math.hypot(current.x-previous.x,current.z-previous.z) > epsilon;
}
