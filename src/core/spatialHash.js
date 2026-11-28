// Uniform grid used for fast "what is near X" queries (enemies, props).
export class SpatialHash {
  constructor(cellSize = 80) {
    this.cellSize = cellSize;
    this.inv = 1 / cellSize;
    this.cells = new Map();
    this.used = [];
  }

  static key(cx, cy) { return (cx + 32768) * 65536 + (cy + 32768); }

  clear() {
    for (const arr of this.used) arr.length = 0;
    this.used.length = 0;
    if (this.cells.size > 6000) this.cells.clear(); // the player wandered far: drop stale cells
  }

  insert(e) {
    const k = SpatialHash.key(Math.floor(e.x * this.inv), Math.floor(e.y * this.inv));
    let arr = this.cells.get(k);
    if (!arr) { arr = []; this.cells.set(k, arr); }
    if (arr.length === 0) this.used.push(arr);
    arr.push(e);
  }

  /** Collects entities whose circle overlaps the query circle into `out`. */
  query(x, y, r, out = []) {
    out.length = 0;
    const pad = r + 40; // max entity radius tolerance
    const x0 = Math.floor((x - pad) * this.inv), x1 = Math.floor((x + pad) * this.inv);
    const y0 = Math.floor((y - pad) * this.inv), y1 = Math.floor((y + pad) * this.inv);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const arr = this.cells.get(SpatialHash.key(cx, cy));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const e = arr[i];
          if (e.dead) continue;
          const dx = e.x - x, dy = e.y - y, rr = r + e.radius;
          if (dx * dx + dy * dy <= rr * rr) out.push(e);
        }
      }
    }
    return out;
  }

  /** Nearest entity within maxR passing `filter`. */
  nearest(x, y, maxR, filter) {
    let best = null, bestD = maxR * maxR;
    const x0 = Math.floor((x - maxR) * this.inv), x1 = Math.floor((x + maxR) * this.inv);
    const y0 = Math.floor((y - maxR) * this.inv), y1 = Math.floor((y + maxR) * this.inv);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const arr = this.cells.get(SpatialHash.key(cx, cy));
        if (!arr) continue;
        for (const e of arr) {
          if (e.dead || (filter && !filter(e))) continue;
          const d = (e.x - x) ** 2 + (e.y - y) ** 2;
          if (d < bestD) { bestD = d; best = e; }
        }
      }
    }
    return best;
  }
}
