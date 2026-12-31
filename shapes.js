import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js";

// Block shapes. Ramps rise toward -z; rotate the block to face them elsewhere.
export const PALETTE = [
  { id: "block",    label: "Block",    shape: "box",   w: 2,   h: 1, d: 2 },
  { id: "floor",    label: "Floor",    shape: "box",   w: 8,   h: 1, d: 8 },
  { id: "wall",     label: "Wall",     shape: "box",   w: 1,   h: 6, d: 6 },
  { id: "pillar",   label: "Pillar",   shape: "box",   w: 2,   h: 6, d: 2 },
  { id: "ramp",     label: "Ramp",     shape: "ramp",  w: 4,   h: 2, d: 6 },
  { id: "steep",    label: "Steep",    shape: "ramp",  w: 4,   h: 4, d: 5 },
  { id: "slide",    label: "Slide",    shape: "ramp",  w: 4,   h: 6, d: 16 },
  { id: "curve",    label: "Curve",    shape: "curve", w: 4,   h: 4, d: 8 }
];

export function buildGeometry(shape, w, h, d) {
  const positions = [], uvs = [];
  const x0 = -w / 2, x1 = w / 2, base = -h / 2;
  const segments = shape === "curve" ? 14 : shape === "ramp" ? 1 : 0;

  // Adds a triangle, flipped if needed so that it faces `out`.
  const tri = (a, b, c, out) => {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-10) return;
    if (n.dot(out) < 0) [b, c] = [c, b];
    const ax = Math.abs(out.x), ay = Math.abs(out.y), az = Math.abs(out.z);
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z);
      if (ay >= ax && ay >= az) uvs.push(p.x / 2, p.z / 2);
      else if (ax >= az) uvs.push(p.z / 2, p.y / 2);
      else uvs.push(p.x / 2, p.y / 2);
    }
  };
  const quad = (a, b, c, e, out) => { tri(a, b, c, out); tri(a, c, e, out); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // Height of the top surface from the front (t = 0) to the back (t = 1).
  const top = (t) => !segments ? h / 2 : base + h * (shape === "curve" ? t * t : t);
  const count = segments || 1;
  for (let i = 0; i < count; i++) {
    const t0 = i / count, t1 = (i + 1) / count;
    const z0 = d / 2 - d * t0, z1 = d / 2 - d * t1, y0 = top(t0), y1 = top(t1);
    quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y1, z1), V(x0, y1, z1), V(0, d, y1 - y0));
    quad(V(x0, base, z0), V(x0, base, z1), V(x0, y1, z1), V(x0, y0, z0), V(-1, 0, 0));
    quad(V(x1, base, z0), V(x1, base, z1), V(x1, y1, z1), V(x1, y0, z0), V(1, 0, 0));
  }
  quad(V(x0, base, d / 2), V(x1, base, d / 2), V(x1, base, -d / 2), V(x0, base, -d / 2), V(0, -1, 0));
  quad(V(x0, base, -d / 2), V(x1, base, -d / 2), V(x1, top(1), -d / 2), V(x0, top(1), -d / 2), V(0, 0, -1));
  quad(V(x0, base, d / 2), V(x1, base, d / 2), V(x1, top(0), d / 2), V(x0, top(0), d / 2), V(0, 0, 1));

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  geometry.parameters = { width: w, height: h, depth: d };
  return geometry;
}
