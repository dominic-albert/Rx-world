// Static collision (axis-aligned boxes on the floor plane), walkable pads and a grid
// navigation mesh used for guided navigation and background attendees.
import * as THREE from 'three';

export const HALL = { minX: -40, maxX: 40, minZ: -30, maxZ: 30, height: 14 };

export class CollisionWorld {
  constructor() {
    this.boxes = [];       // { minX, minZ, maxX, maxZ }
    this.pads = [];        // walkable raised floors { minX, minZ, maxX, maxZ, h }
    this.blockers = [];    // meshes that block the camera
    this._box = new THREE.Box3();
  }

  addBox(minX, minZ, maxX, maxZ, tag, h) { this.boxes.push({ minX, minZ, maxX, maxZ, tag, h }); }

  // Distance along a ray to the first town box (boxes that carry a height), or Infinity.
  // Used to pull the follow camera in front of buildings without raycasting meshes.
  rayBoxes(o, d, far) {
    let best = far;
    for (const b of this.boxes) {
      if (b.h === undefined || b.h < 1.2) continue;
      let t0 = 0, t1 = best;
      for (const [oa, da, lo, hi] of [[o.x, d.x, b.minX, b.maxX], [o.y, d.y, 0, b.h], [o.z, d.z, b.minZ, b.maxZ]]) {
        if (Math.abs(da) < 1e-9) { if (oa < lo || oa > hi) { t0 = Infinity; break; } continue; }
        let ta = (lo - oa) / da, tb = (hi - oa) / da;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        if (t0 > t1) break;
      }
      if (t0 <= t1 && t0 < best && t0 > 0) best = t0;
    }
    return best;
  }
  removeTag(tag) { this.boxes = this.boxes.filter((b) => b.tag !== tag); }

  addObject(obj, pad = 0) {
    obj.updateWorldMatrix(true, true);
    this._box.setFromObject(obj);
    const b = this._box;
    this.addBox(b.min.x - pad, b.min.z - pad, b.max.x + pad, b.max.z + pad);
  }

  // Collect every mesh flagged with userData.collider / userData.blocker below root.
  harvest(root) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.userData.collider) this.addObject(o, o.userData.colliderPad || 0);
      if (o.userData.blocker) this.blockers.push(o);
    });
  }

  addPad(minX, minZ, maxX, maxZ, h) { this.pads.push({ minX, minZ, maxX, maxZ, h }); }

  groundHeight(x, z) {
    let h = 0;
    for (const p of this.pads) if (x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ) h = Math.max(h, p.h);
    return h;
  }

  // Push a circle (x,z,r) out of every box. Mutates and returns pos.
  resolveCircle(pos, r) {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.boxes) {
        if (pos.x < b.minX - r || pos.x > b.maxX + r || pos.z < b.minZ - r || pos.z > b.maxZ + r) continue;
        const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          pos.x += (dx / d) * (r - d); pos.z += (dz / d) * (r - d);
        } else {
          // Centre inside the box: exit along the shallowest axis.
          const l = pos.x - b.minX, rr = b.maxX - pos.x, t = pos.z - b.minZ, bt = b.maxZ - pos.z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) pos.x = b.minX - r; else if (m === rr) pos.x = b.maxX + r;
          else if (m === t) pos.z = b.minZ - r; else pos.z = b.maxZ + r;
        }
        moved = true;
      }
      if (!moved) break;
    }
    return pos;
  }

  pointFree(x, z, r = 0) {
    for (const b of this.boxes) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return false;
    return x > HALL.minX + r && x < HALL.maxX - r && z > HALL.minZ + r && z < HALL.maxZ - r;
  }
}

// Uniform grid A* over the hall floor.
export class NavGrid {
  constructor(world, cell = 0.5, clearance = 0.5) {
    this.cell = cell;
    this.w = Math.round((HALL.maxX - HALL.minX) / cell);
    this.h = Math.round((HALL.maxZ - HALL.minZ) / cell);
    this.free = new Uint8Array(this.w * this.h);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const [x, z] = this.toWorld(i, j);
      this.free[j * this.w + i] = world.pointFree(x, z, clearance) ? 1 : 0;
    }
    this.g = new Float32Array(this.w * this.h);
    this.parent = new Int32Array(this.w * this.h);
    this.stamp = new Uint32Array(this.w * this.h);
    this.closed = new Uint32Array(this.w * this.h);
    this.run = 0;
  }
  toWorld(i, j) { return [HALL.minX + (i + 0.5) * this.cell, HALL.minZ + (j + 0.5) * this.cell]; }
  toCell(x, z) {
    return [Math.max(0, Math.min(this.w - 1, Math.floor((x - HALL.minX) / this.cell))), Math.max(0, Math.min(this.h - 1, Math.floor((z - HALL.minZ) / this.cell)))];
  }
  isFree(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && this.free[j * this.w + i] === 1; }

  nearestFree(i, j) {
    if (this.isFree(i, j)) return [i, j];
    for (let r = 1; r < 20; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (this.isFree(i + di, j + dj)) return [i + di, j + dj];
    }
    return [i, j];
  }

  lineFree(a, b) {
    const [ai, aj] = a, [bi, bj] = b;
    const n = Math.ceil(Math.max(Math.abs(bi - ai), Math.abs(bj - aj)) * 2) || 1;
    for (let k = 0; k <= n; k++) {
      const i = Math.round(ai + ((bi - ai) * k) / n), j = Math.round(aj + ((bj - aj) * k) / n);
      if (!this.isFree(i, j)) return false;
    }
    return true;
  }

  // Returns an array of [x, z] waypoints (smoothed), or null.
  findPath(sx, sz, tx, tz) {
    const W = this.w;
    const s = this.nearestFree(...this.toCell(sx, sz));
    const t = this.nearestFree(...this.toCell(tx, tz));
    const run = ++this.run;
    const startIdx = s[1] * W + s[0], goal = t[1] * W + t[0];
    const heap = new MinHeap();
    this.g[startIdx] = 0; this.stamp[startIdx] = run; this.parent[startIdx] = -1;
    heap.push(startIdx, 0);
    const hfn = (i, j) => { const dx = Math.abs(i - t[0]), dy = Math.abs(j - t[1]); return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    let found = false, guard = 0;
    while (heap.size && guard++ < 40000) {
      const cur = heap.pop();
      if (cur === goal) { found = true; break; }
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      const ci = cur % W, cj = (cur / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!this.isFree(ni, nj)) continue;
        if (di && dj && (!this.isFree(ci + di, cj) || !this.isFree(ci, cj + dj))) continue;
        const nIdx = nj * W + ni;
        if (this.closed[nIdx] === run) continue;
        const ng = this.g[cur] + (di && dj ? Math.SQRT2 : 1);
        if (this.stamp[nIdx] !== run || ng < this.g[nIdx]) {
          this.stamp[nIdx] = run; this.g[nIdx] = ng; this.parent[nIdx] = cur;
          heap.push(nIdx, ng + hfn(ni, nj));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let c = goal; c !== -1; c = this.parent[c]) cells.push([c % W, (c / W) | 0]);
    cells.reverse();
    // String-pull: keep only the cells needed to preserve line of sight.
    const out = [cells[0]];
    let anchor = 0;
    for (let k = 2; k < cells.length; k++) {
      if (!this.lineFree(cells[anchor], cells[k])) { out.push(cells[k - 1]); anchor = k - 1; }
    }
    out.push(cells[cells.length - 1]);
    const pts = out.map(([i, j]) => this.toWorld(i, j));
    pts[0] = [sx, sz];
    pts[pts.length - 1] = this.toWorld(t[0], t[1]);
    return pts;
  }

  randomFreePoint(rng = Math.random) {
    for (let k = 0; k < 200; k++) {
      const i = (rng() * this.w) | 0, j = (rng() * this.h) | 0;
      if (this.isFree(i, j)) return this.toWorld(i, j);
    }
    return [0, 10];
  }
}

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pr) {
    const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pr);
    while (i > 0) { const par = (i - 1) >> 1; if (p[par] <= pr) break; k[i] = k[par]; p[i] = p[par]; i = par; }
    k[i] = key; p[i] = pr;
  }
  pop() {
    const k = this.k, p = this.p, top = k[0], lk = k.pop(), lp = p.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      while (true) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && p[c + 1] < p[c]) c++;
        if (p[c] >= lp) break;
        k[i] = k[c]; p[i] = p[c]; i = c;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
