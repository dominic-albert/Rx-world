// Guided navigation to a selected booth: A* path drawn as animated floor chevrons,
// a light beacon over the destination, and data for the HUD compass.
import * as THREE from 'three';
import { store, toast } from '../state/store.js';
import { chevronTexture } from '../world/textures.js';

const MAX = 160, STEP = 1.1;
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export class Navigation {
  constructor(scene, nav, targets) {
    this.nav = nav; this.targets = targets; // id -> { approachPoint, interactPoint, radius, data }
    this.path = null; this.repath = 0; this.length = 0;
    const mat = new THREE.MeshBasicMaterial({ map: chevronTexture(), color: '#ff3d6e', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    this.chevrons = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.7, 0.7), mat, MAX);
    this.chevrons.count = 0; this.chevrons.renderOrder = 3; this.chevrons.frustumCulled = false;
    scene.add(this.chevrons);

    this.beacon = new THREE.Group();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 12, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ff3d6e', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    col.position.y = 6; this.beacon.add(col);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshBasicMaterial({ color: '#ff3d6e', toneMapped: false }));
    gem.position.y = 3.2; this.beacon.add(gem); this.gem = gem;
    this.beacon.visible = false; scene.add(this.beacon);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3();
    this.groundHeight = null;
    this.info = null;
    this.lastTarget = null;
  }

  update(t, dt, playerPos) {
    const id = store.get().navTarget;
    if (id !== this.lastTarget) { this.lastTarget = id; this.repath = 0; this.path = null; }
    if (!id) { this.path = null; this.chevrons.count = 0; this.beacon.visible = false; this.info = null; return; }
    const tg = this.targets[id];
    const dest = tg.approachPoint;
    this.beacon.visible = true;
    this.beacon.position.set(tg.interactPoint.x, 0, tg.interactPoint.z);
    this.gem.rotation.y = t * 2; this.gem.position.y = 3.2 + Math.sin(t * 3) * 0.2;

    this.repath -= dt;
    if (this.repath <= 0) { this.path = this.nav.findPath(playerPos.x, playerPos.z, dest.x, dest.z); this.repath = 0.4; }
    const direct = Math.hypot(dest.x - playerPos.x, dest.z - playerPos.z);
    if (direct < tg.radius) {
      store.set({ navTarget: null });
      toast(`You've arrived at ${tg.data?.name || 'your destination'} — press E to explore`, 'success');
      return;
    }
    if (!this.path) { this.chevrons.count = 0; return; }

    // Lay chevrons along the polyline, scrolling forward over time.
    const pts = this.path; let n = 0, carry = (t * 1.6) % STEP, total = 0;
    for (let i = 0; i < pts.length - 1 && n < MAX; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const seg = Math.hypot(bx - ax, bz - az); if (seg < 1e-3) continue;
      const yaw = Math.atan2(bx - ax, bz - az);
      for (let d = carry; d < seg && n < MAX; d += STEP) {
        const k = d / seg, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        if (total + d < 0.9) continue; // keep the area around the feet clear
        this._q.setFromAxisAngle(UP, yaw + Math.PI).multiply(FLAT);
        this._p.set(x, 0.025 + (this.groundHeight ? this.groundHeight(x, z) : 0), z);
        this._m.compose(this._p, this._q, ONE);
        this.chevrons.setMatrixAt(n++, this._m);
      }
      carry = (carry - seg) % STEP; if (carry < 0) carry += STEP;
      total += seg;
    }
    this.chevrons.count = n;
    this.chevrons.instanceMatrix.needsUpdate = true;
    this.length = total;
    // Direction toward the next corner for the HUD arrow.
    const next = pts[1] || pts[0];
    this.info = { id, distance: total, dir: Math.atan2(next[0] - playerPos.x, next[1] - playerPos.z), name: tg.data?.name, code: tg.data?.code };
  }
}
