// Bakes models-src/carpet.glb (a 58k-triangle scanned rug) into two textures
// for a flat plane: the rug's colour, and a normal map that carries both its
// tufted pile and the scan's own fine normal map. Run with `npm run carpet`
// after replacing the source model; the room reads public/carpet-*.webp.
//
// The rug is stretched over the whole floor (x and z only), so the normals are
// baked for that stretch. Keep ROOM_W / ROOM_D in step with src/scene/roomDims.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'models-src', 'carpet.glb');
const OUT_COLOR = join(ROOT, 'public', 'carpet-color.webp');
const OUT_NORMAL = join(ROOT, 'public', 'carpet-normal.webp');

const ROOM_W = 5.2;
const ROOM_D = 1.5 + 4.08;
const SIZE = 1024;
/** The room only ever sees the rug from across the floor; 768 is plenty for its colour. */
const COLOR_SIZE = 768;

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(SRC);

const meshNode = doc.getRoot().listNodes().find((node) => node.getMesh());
const prim = meshNode.getMesh().listPrimitives()[0];
const material = prim.getMaterial();
const nodeScale = meshNode.getScale()[0];

async function rawTexture(texture) {
  const { data, info } = await sharp(Buffer.from(texture.getImage()))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

const colorTex = await rawTexture(material.getBaseColorTexture());
const normalTex = await rawTexture(material.getNormalTexture());

/** Bilinear sample with glTF UVs (origin top-left, repeat wrap). */
function sample(tex, u, v, out) {
  const x = (((u % 1) + 1) % 1) * tex.w - 0.5;
  const y = (((v % 1) + 1) % 1) * tex.h - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  for (let c = 0; c < 3; c++) out[c] = 0;
  for (const [dx, dy, wgt] of [
    [0, 0, (1 - fx) * (1 - fy)],
    [1, 0, fx * (1 - fy)],
    [0, 1, (1 - fx) * fy],
    [1, 1, fx * fy],
  ]) {
    const px = Math.min(tex.w - 1, Math.max(0, x0 + dx));
    const py = Math.min(tex.h - 1, Math.max(0, y0 + dy));
    const i = (py * tex.w + px) * 4;
    for (let c = 0; c < 3; c++) out[c] += tex.data[i + c] * wgt;
  }
  return out;
}

const pos = prim.getAttribute('POSITION');
const uv = prim.getAttribute('TEXCOORD_0');
const nor = prim.getAttribute('NORMAL');
const tan = prim.getAttribute('TANGENT');
const idx = prim.getIndices();
const count = pos.getCount();

const P = new Float32Array(count * 3);
const UV = new Float32Array(count * 2);
const NO = new Float32Array(count * 3);
const TA = new Float32Array(count * 4);
const tmp = [0, 0, 0, 0];
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (let i = 0; i < count; i++) {
  pos.getElement(i, tmp);
  P.set([tmp[0] * nodeScale, tmp[1] * nodeScale, tmp[2] * nodeScale], i * 3);
  minX = Math.min(minX, P[i * 3]);
  maxX = Math.max(maxX, P[i * 3]);
  minY = Math.min(minY, P[i * 3 + 1]);
  maxY = Math.max(maxY, P[i * 3 + 1]);
  uv.getElement(i, tmp);
  UV.set([tmp[0], tmp[1]], i * 2);
  nor.getElement(i, tmp);
  NO.set([tmp[0], tmp[1], tmp[2]], i * 3);
  tan.getElement(i, tmp);
  TA.set([tmp[0], tmp[1], tmp[2], tmp[3]], i * 4);
}

// Local x runs along the room's width and local y along its depth (the model
// is turned -90° about x, so local z is up and world z = -local y). Row 0 of
// the output is the plane's +v edge, which is local +y.
const spanX = maxX - minX;
const spanY = maxY - minY;
const toCol = (x) => ((x - minX) / spanX) * SIZE - 0.5;
const toRow = (y) => ((maxY - y) / spanY) * SIZE - 0.5;

const depth = new Float32Array(SIZE * SIZE).fill(-Infinity);
const color = new Uint8ClampedArray(SIZE * SIZE * 4);
const normal = new Uint8ClampedArray(SIZE * SIZE * 4);

// World stretch applied by the room; normals go through its inverse.
const kx = ROOM_W / spanX;
const kz = ROOM_D / spanY;

const c = [0, 0, 0];
const nt = [0, 0, 0];
const triangles = idx ? idx.getCount() / 3 : count / 3;
for (let t = 0; t < triangles; t++) {
  const a = idx ? idx.getScalar(t * 3) : t * 3;
  const b = idx ? idx.getScalar(t * 3 + 1) : t * 3 + 1;
  const d = idx ? idx.getScalar(t * 3 + 2) : t * 3 + 2;
  const vs = [a, b, d];
  const sx = vs.map((v) => toCol(P[v * 3]));
  const sy = vs.map((v) => toRow(P[v * 3 + 1]));
  const area = (sx[1] - sx[0]) * (sy[2] - sy[0]) - (sx[2] - sx[0]) * (sy[1] - sy[0]);
  if (Math.abs(area) < 1e-9) continue;
  const x0 = Math.max(0, Math.floor(Math.min(...sx)));
  const x1 = Math.min(SIZE - 1, Math.ceil(Math.max(...sx)));
  const y0 = Math.max(0, Math.floor(Math.min(...sy)));
  const y1 = Math.min(SIZE - 1, Math.ceil(Math.max(...sy)));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const w0 = ((sx[1] - px) * (sy[2] - py) - (sx[2] - px) * (sy[1] - py)) / area;
      const w1 = ((sx[2] - px) * (sy[0] - py) - (sx[0] - px) * (sy[2] - py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
      const w = [w0, w1, w2];
      let z = 0;
      for (let k = 0; k < 3; k++) z += P[vs[k] * 3 + 2] * w[k];
      const cell = py * SIZE + px;
      // Top surface only: the scan's underside and edges sit below it.
      if (z <= depth[cell]) continue;
      depth[cell] = z;

      let u = 0, v = 0;
      const n = [0, 0, 0];
      const tg = [0, 0, 0];
      let sign = 0;
      for (let k = 0; k < 3; k++) {
        u += UV[vs[k] * 2] * w[k];
        v += UV[vs[k] * 2 + 1] * w[k];
        for (let j = 0; j < 3; j++) {
          n[j] += NO[vs[k] * 3 + j] * w[k];
          tg[j] += TA[vs[k] * 4 + j] * w[k];
        }
        sign += TA[vs[k] * 4 + 3] * w[k];
      }
      sample(colorTex, u, v, c);
      color.set([c[0], c[1], c[2], 255], cell * 4);

      // Tangent-space detail normal → model space, through the vertex frame.
      sample(normalTex, u, v, nt);
      const tx = nt[0] / 127.5 - 1;
      const ty = nt[1] / 127.5 - 1;
      const tz = nt[2] / 127.5 - 1;
      const nl = Math.hypot(...n) || 1;
      for (let j = 0; j < 3; j++) n[j] /= nl;
      const tdot = tg[0] * n[0] + tg[1] * n[1] + tg[2] * n[2];
      for (let j = 0; j < 3; j++) tg[j] -= n[j] * tdot;
      const tl = Math.hypot(...tg) || 1;
      for (let j = 0; j < 3; j++) tg[j] /= tl;
      const s = sign < 0 ? -1 : 1;
      const bt = [
        (n[1] * tg[2] - n[2] * tg[1]) * s,
        (n[2] * tg[0] - n[0] * tg[2]) * s,
        (n[0] * tg[1] - n[1] * tg[0]) * s,
      ];
      const m = [0, 1, 2].map((j) => tg[j] * tx + bt[j] * ty + n[j] * tz);
      // Model → room (z up → y up), then the inverse of the x/z stretch.
      let wx = m[0] / kx;
      let wy = m[2];
      let wz = -m[1] / kz;
      const wl = Math.hypot(wx, wy, wz) || 1;
      wx /= wl;
      wy /= wl;
      wz /= wl;
      // Plane tangent space: +u is world +x, +v is world -z, normal is +y.
      normal.set(
        [(wx * 0.5 + 0.5) * 255, (-wz * 0.5 + 0.5) * 255, (wy * 0.5 + 0.5) * 255, 255],
        cell * 4,
      );
    }
  }
}

// Fill any cell the scan didn't cover from its nearest covered neighbour.
let holes = 0;
for (let pass = 0; pass < 32; pass++) {
  let filled = 0;
  for (let cell = 0; cell < SIZE * SIZE; cell++) {
    if (depth[cell] !== -Infinity) continue;
    const x = cell % SIZE;
    const y = (cell - x) / SIZE;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= SIZE || ny >= SIZE) continue;
      const other = ny * SIZE + nx;
      if (depth[other] === -Infinity || depth[other] === -1e9) continue;
      color.copyWithin(cell * 4, other * 4, other * 4 + 4);
      normal.copyWithin(cell * 4, other * 4, other * 4 + 4);
      depth[cell] = -1e9;
      filled++;
      break;
    }
  }
  for (let cell = 0; cell < SIZE * SIZE; cell++) if (depth[cell] === -1e9) depth[cell] = -1e8;
  if (!filled) break;
  holes += filled;
}

const heights = [...depth].filter((z) => z > -1e7).sort((a, b) => a - b);
const median = heights[Math.floor(heights.length / 2)] + meshNode.getTranslation()[2];

const raw = { raw: { width: SIZE, height: SIZE, channels: 4 } };
await sharp(Buffer.from(color.buffer), raw).removeAlpha().resize(COLOR_SIZE, COLOR_SIZE).webp({ quality: 78, effort: 6 }).toFile(OUT_COLOR);
await sharp(Buffer.from(normal.buffer), raw).removeAlpha().webp({ quality: 90, effort: 6 }).toFile(OUT_NORMAL);
console.log(`filled ${holes} cells; pile median height ${median.toFixed(4)} m`);
