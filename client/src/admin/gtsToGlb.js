/*
  Convert an ASCII GNU Triangulated Surface (.gts) file into a binary glTF 2.0 (.glb) File
  in the browser, with a PBR "metal" material so Viewer3D colour switching works automatically.
*/

function tokenize(text) {
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const clean = raw.replace(/#.*$/, '').trim();
    if (clean) lines.push(clean.split(/\s+/));
  }
  return lines;
}

export async function convertGtsToGlb(file) {
  const text = await file.text();
  const lines = tokenize(text);
  if (!lines.length) throw new Error('The .gts file is empty.');

  const nv = parseInt(lines[0][0], 10);
  const ne = parseInt(lines[0][1], 10);
  const nf = parseInt(lines[0][2], 10);
  if (!Number.isFinite(nv) || !Number.isFinite(ne) || !Number.isFinite(nf) || nv < 3 || nf < 1) {
    throw new Error('Invalid .gts header — could not read vertices, edges, and faces.');
  }
  if (lines.length < 1 + nv + ne + nf) {
    throw new Error('The .gts file appears truncated or incomplete.');
  }

  // 1. Vertices
  const rawPos = new Float32Array(nv * 3);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) {
    const p = lines[1 + i];
    const x = parseFloat(p[0]);
    const y = parseFloat(p[1]);
    const z = parseFloat(p[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      throw new Error(`Invalid vertex coordinates at vertex ${i + 1}.`);
    }
    rawPos[i * 3] = x;
    rawPos[i * 3 + 1] = y;
    rawPos[i * 3 + 2] = z;
    if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x;
    if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y;
    if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
  }

  // Center at origin and normalize to ~25mm max span for consistent camera framing
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) || 1;
  const scale = 0.025 / span;

  const positions = new Float32Array(nv * 3);
  const pMin = [Infinity, Infinity, Infinity];
  const pMax = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) {
    const x = (rawPos[i * 3] - cx) * scale;
    const y = (rawPos[i * 3 + 1] - cy) * scale;
    const z = (rawPos[i * 3 + 2] - cz) * scale;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    if (x < pMin[0]) pMin[0] = x; if (x > pMax[0]) pMax[0] = x;
    if (y < pMin[1]) pMin[1] = y; if (y > pMax[1]) pMax[1] = y;
    if (z < pMin[2]) pMin[2] = z; if (z > pMax[2]) pMax[2] = z;
  }

  // 2. Edges (1-based -> 0-based)
  const edges = new Int32Array(ne * 2);
  for (let i = 0; i < ne; i++) {
    const e = lines[1 + nv + i];
    edges[i * 2] = parseInt(e[0], 10) - 1;
    edges[i * 2 + 1] = parseInt(e[1], 10) - 1;
  }

  // 3. Faces (3 edges -> 3 ordered vertex indices)
  const indices = new Uint32Array(nf * 3);
  let outCount = 0;
  let signedVol = 0;
  for (let i = 0; i < nf; i++) {
    const f = lines[1 + nv + ne + i];
    const e1 = parseInt(f[0], 10) - 1;
    const e2 = parseInt(f[1], 10) - 1;
    if (e1 < 0 || e1 >= ne || e2 < 0 || e2 >= ne) continue;
    const u1 = edges[e1 * 2];
    const v1 = edges[e1 * 2 + 1];
    const u2 = edges[e2 * 2];
    const v2 = edges[e2 * 2 + 1];
    let a, b, c;
    if (v1 === u2) { a = u1; b = v1; c = v2; }
    else if (v1 === v2) { a = u1; b = v1; c = u2; }
    else if (u1 === u2) { a = v1; b = u1; c = v2; }
    else if (u1 === v2) { a = v1; b = u1; c = u2; }
    else continue;

    if (a < 0 || a >= nv || b < 0 || b >= nv || c < 0 || c >= nv) continue;
    indices[outCount] = a;
    indices[outCount + 1] = b;
    indices[outCount + 2] = c;
    outCount += 3;

    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cxp = positions[c * 3], cyp = positions[c * 3 + 1], czp = positions[c * 3 + 2];
    signedVol += ax * (by * czp - bz * cyp) + ay * (bz * cxp - bx * czp) + az * (bx * cyp - by * cxp);
  }

  if (outCount === 0) throw new Error('No valid triangles found in the .gts file.');
  const idxArr = outCount === indices.length ? indices : indices.subarray(0, outCount);

  // Ensure outward-facing winding for closed shells
  if (signedVol < 0) {
    for (let i = 0; i < idxArr.length; i += 3) {
      const tmp = idxArr[i + 1];
      idxArr[i + 1] = idxArr[i + 2];
      idxArr[i + 2] = tmp;
    }
  }

  // 4. Smooth area-weighted vertex normals
  const normals = new Float32Array(nv * 3);
  for (let i = 0; i < idxArr.length; i += 3) {
    const i0 = idxArr[i] * 3;
    const i1 = idxArr[i + 1] * 3;
    const i2 = idxArr[i + 2] * 3;
    const ax = positions[i1] - positions[i0], ay = positions[i1 + 1] - positions[i0 + 1], az = positions[i1 + 2] - positions[i0 + 2];
    const bx = positions[i2] - positions[i0], by = positions[i2 + 1] - positions[i0 + 1], bz = positions[i2 + 2] - positions[i0 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;
    normals[i0] += nx; normals[i0 + 1] += ny; normals[i0 + 2] += nz;
    normals[i1] += nx; normals[i1 + 1] += ny; normals[i1 + 2] += nz;
    normals[i2] += nx; normals[i2 + 1] += ny; normals[i2 + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }

  // 5. Pack binary glTF (.glb)
  const idxByteLen = idxArr.byteLength;
  const posByteLen = positions.byteLength;
  const normByteLen = normals.byteLength;
  const binRawLen = idxByteLen + posByteLen + normByteLen;
  const binLen = (binRawLen + 3) & ~3;

  const gltf = {
    asset: { version: '2.0', generator: 'LEON GTS Converter' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'metal', mesh: 0 }],
    meshes: [{
      name: 'metal',
      primitives: [{
        attributes: { POSITION: 1, NORMAL: 2 },
        indices: 0,
        mode: 4,
        material: 0,
      }],
    }],
    materials: [{
      name: 'metal',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1.0, 0.74, 0.30, 1.0],
        metallicFactor: 1.0,
        roughnessFactor: 0.14,
      },
    }],
    accessors: [
      { bufferView: 0, componentType: 5125, count: idxArr.length, type: 'SCALAR', min: [0], max: [nv - 1] },
      { bufferView: 1, componentType: 5126, count: nv, type: 'VEC3', min: pMin, max: pMax },
      { bufferView: 2, componentType: 5126, count: nv, type: 'VEC3' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: idxByteLen, target: 34963 },
      { buffer: 0, byteOffset: idxByteLen, byteLength: posByteLen, target: 34962 },
      { buffer: 0, byteOffset: idxByteLen + posByteLen, byteLength: normByteLen, target: 34962 },
    ],
    buffers: [{ byteLength: binRawLen }],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLen = (jsonBytes.length + 3) & ~3;
  const totalLen = 12 + 8 + jsonLen + 8 + binLen;

  const out = new ArrayBuffer(totalLen);
  const view = new DataView(out);
  const u8 = new Uint8Array(out);

  // Header
  view.setUint32(0, 0x46546c67, true); // glTF
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  // JSON chunk
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4e4f534a, true); // JSON
  u8.set(jsonBytes, 20);
  for (let i = jsonBytes.length; i < jsonLen; i++) u8[20 + i] = 0x20;

  // BIN chunk
  const binHdrOff = 20 + jsonLen;
  view.setUint32(binHdrOff, binLen, true);
  view.setUint32(binHdrOff + 4, 0x004e4942, true); // BIN\0
  const binOff = binHdrOff + 8;
  u8.set(new Uint8Array(idxArr.buffer, idxArr.byteOffset, idxByteLen), binOff);
  u8.set(new Uint8Array(positions.buffer, positions.byteOffset, posByteLen), binOff + idxByteLen);
  u8.set(new Uint8Array(normals.buffer, normals.byteOffset, normByteLen), binOff + idxByteLen + posByteLen);

  const glbName = (file.name || 'model.gts').replace(/\.gts$/i, '') + '.glb';
  return new File([out], glbName, { type: 'model/gltf-binary' });
}

