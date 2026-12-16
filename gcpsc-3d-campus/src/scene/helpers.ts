import * as THREE from 'three';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
}

export interface WalkSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd?: number;
  slopeAxis?: 'x' | 'z';
}

const _dummy = new THREE.Object3D();
const _unitBox = new THREE.BoxGeometry(1, 1, 1);

/**
 * Scales BoxGeometry UVs proportionally to world dimensions so bricks, plaster,
 * and tiles keep consistent physical scale across panels of any size.
 */
export function makeWorldUVBox(
  w: number,
  h: number,
  d: number,
  tileU = 2.4,
  tileV = 2.4,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // BoxGeometry face order: +X (d,h), -X (d,h), +Y (w,d), -Y (w,d), +Z (w,h), -Z (w,h)
  const dims: [number, number][] = [
    [d / tileU, h / tileV],
    [d / tileU, h / tileV],
    [w / tileU, d / tileV],
    [w / tileU, d / tileV],
    [w / tileU, h / tileV],
    [w / tileU, h / tileV],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    const base = f * 4;
    for (let i = 0; i < 4; i++) {
      uv.setXY(base + i, uv.getX(base + i) * su, uv.getY(base + i) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export function addBox(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  material: THREE.Material | THREE.Material[],
  opts?: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    worldUV?: number;
    anchorBottom?: boolean;
  },
): THREE.Mesh {
  const geo = opts?.worldUV
    ? makeWorldUVBox(w, h, d, opts.worldUV, opts.worldUV)
    : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, opts?.anchorBottom ? y + h * 0.5 : y, z);
  mesh.castShadow = opts?.castShadow ?? true;
  mesh.receiveShadow = opts?.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

interface BatchItem {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

/**
 * Batches hundreds of thin identical-material architectural bars (railings,
 * balusters, mullions, louvers) into a single InstancedMesh draw call.
 */
export class BoxBatcher {
  private buckets = new Map<THREE.Material, BatchItem[]>();

  add(
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    let list = this.buckets.get(mat);
    if (!list) {
      list = [];
      this.buckets.set(mat, list);
    }
    list.push({ x, y, z, sx, sy, sz, rx, ry, rz });
  }

  /** Adds a horizontal 4-bar + vertical-post tubular veranda railing (matches Photo 3 front verandas). */
  addHorizontalRailing(
    mat: THREE.Material,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    height = 1.0,
    bars = 4,
    postSpacing = 1.65,
  ): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) return;
    const ry = -Math.atan2(dz, dx);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;

    // Horizontal rails
    for (let i = 1; i <= bars; i++) {
      const t = i / bars;
      const thick = i === bars ? 0.055 : 0.032;
      this.add(mat, cx, baseY + height * t, cz, len, thick, thick, 0, ry, 0);
    }
    // Bottom curb rail
    this.add(mat, cx, baseY + 0.06, cz, len, 0.032, 0.032, 0, ry, 0);

    // Vertical stanchion posts
    const segs = Math.max(1, Math.round(len / postSpacing));
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      this.add(mat, px, baseY + height * 0.5, pz, 0.048, height, 0.048, 0, ry, 0);
    }
  }

  /** Adds a vertical-baluster courtyard corridor railing (matches Photo 3 inner courtyard). */
  addBalusterRailing(
    mat: THREE.Material,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    height = 0.98,
    balusterSpacing = 0.24,
  ): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.08) return;
    const ry = -Math.atan2(dz, dx);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;

    // Top, upper-mid, and bottom rails
    this.add(mat, cx, baseY + height, cz, len, 0.055, 0.055, 0, ry, 0);
    this.add(mat, cx, baseY + height * 0.82, cz, len, 0.03, 0.03, 0, ry, 0);
    this.add(mat, cx, baseY + 0.08, cz, len, 0.038, 0.038, 0, ry, 0);

    const count = Math.max(2, Math.round(len / balusterSpacing));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const isPost = i === 0 || i === count || i % 6 === 0;
      const size = isPost ? 0.045 : 0.022;
      this.add(mat, x1 + dx * t, baseY + height * 0.5, z1 + dz * t, size, height, size, 0, ry, 0);
    }
  }

  /** Adds a crisp grid of window mullions centered on a Z-facing or X-facing pane. */
  addWindowGrid(
    frameMat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    cols: number,
    rows: number,
    axis: 'z' | 'x',
    barT = 0.05,
    barD = 0.06,
  ): void {
    const ry = axis === 'z' ? 0 : Math.PI * 0.5;
    // Outer perimeter frame
    this.add(frameMat, x, y + h * 0.5, z, w, barT * 1.4, barD, 0, ry, 0);
    this.add(frameMat, x, y - h * 0.5, z, w, barT * 1.4, barD, 0, ry, 0);
    for (let c = 0; c <= cols; c++) {
      const u = -w * 0.5 + (w * c) / cols;
      const isEdge = c === 0 || c === cols;
      const px = axis === 'z' ? x + u : x;
      const pz = axis === 'z' ? z : z + u;
      this.add(frameMat, px, y, pz, isEdge ? barT * 1.4 : barT, h, barD, 0, ry, 0);
    }
    for (let r = 1; r < rows; r++) {
      const v = -h * 0.5 + (h * r) / rows;
      this.add(frameMat, x, y + v, z, w, barT, barD, 0, ry, 0);
    }
  }

  flush(parent: THREE.Object3D, castShadow = false): void {
    this.buckets.forEach((items, mat) => {
      if (items.length === 0) return;
      const geo = _unitBox.clone();
      const mesh = new THREE.InstancedMesh(geo, mat, items.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        _dummy.position.set(it.x, it.y, it.z);
        _dummy.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
        _dummy.scale.set(it.sx, it.sy, it.sz);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    });
    this.buckets.clear();
  }
}

const _proxyMat = new THREE.MeshBasicMaterial({ visible: false });

export function addZoneProxy(
  parent: THREE.Object3D,
  proxies: THREE.Object3D[],
  zoneId: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), _proxyMat);
  mesh.position.set(x, y, z);
  mesh.layers.set(1);
  mesh.userData.zoneId = zoneId;
  parent.add(mesh);
  proxies.push(mesh);
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
    }
  });
}
