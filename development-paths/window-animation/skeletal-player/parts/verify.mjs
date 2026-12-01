import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { actions, duration, poseAt } from './motion.mjs';
import { meshFor, skinMesh } from './renderer.mjs';

const rig = JSON.parse(await readFile(new URL('assets/rig.json', import.meta.url)));
rig.bindPoints = Object.fromEntries(rig.bones.map((b) => [b.id, b.at]));
const meshes = rig.layers.map((layer) => meshFor(rig, layer));
const keyBones = {
  hair: ['fringe', 'lockTipLeft', 'lockTipRight'],
  face: ['cheekLeft', 'cheekRight', 'jaw'],
  eyes: ['pupilLeft', 'pupilRight', 'lidLeft', 'lidRight'],
  mouth: ['lipLeft', 'lipRight', 'lipMiddle'],
  hands: ['knuckleLeft', 'knuckleRight', 'wristLeft', 'wristRight'],
};
const area = (xy, a, b, c) =>
  (xy[2 * b] - xy[2 * a]) * (xy[2 * c + 1] - xy[2 * a + 1]) -
  (xy[2 * b + 1] - xy[2 * a + 1]) * (xy[2 * c] - xy[2 * a]);
const rounded = (n) => Math.round(n * 10000) / 10000;
const results = {
  sourceSHA256: rig.sourceSHA256,
  size: rig.size,
  layers: rig.layers.length,
  joints: rig.bones.length,
  neutralPlateRGBMaxError: rig.neutralRGBMaxError,
  sampleIntervalMs: 40,
  actions: {},
};

for (const action of actions) {
  const base = poseAt(rig, action, 0),
    rest = meshes.map((m) => skinMesh(m, base));
  const motion = Object.fromEntries(Object.keys(keyBones).map((k) => [k, 0]));
  let minRatio = 1,
    maxPin = 0,
    maxContactBand = 0,
    maxReturn = 0;
  for (let ms = 0; ms <= duration; ms += 40) {
    const pose = poseAt(rig, action, ms);
    for (const [group, ids] of Object.entries(keyBones))
      for (const id of ids) {
        const b = pose.byId.get(id),
          parent = pose.byId.get(b.parent),
          [a, e, c, f, x, y] = parent.skin;
        const inherited = [a * b.at[0] + c * b.at[1] + x, e * b.at[0] + f * b.at[1] + y];
        motion[group] = Math.max(
          motion[group],
          Math.hypot(b.point[0] - inherited[0], b.point[1] - inherited[1]),
        );
      }
    for (const id of ['pinLeft', 'pinRight']) {
      const { at, point } = pose.byId.get(id);
      maxPin = Math.max(maxPin, Math.hypot(point[0] - at[0], point[1] - at[1]));
    }
    for (const [i, mesh] of meshes.entries()) {
      const xy = skinMesh(mesh, pose),
        uv = rest[i],
        tri = mesh.triangles;
      for (let j = 0; j < tri.length; j += 3) {
        const a = tri[j],
          b = tri[j + 1],
          c = tri[j + 2];
        minRatio = Math.min(minRatio, area(xy, a, b, c) / area(uv, a, b, c));
      }
      for (let k = 0; k < mesh.vertices.length; k++) {
        const locked = mesh.layer.group === 'hands' && mesh.vertices[k].y >= rig.railY - 1;
        if (!locked && ms !== duration) continue;
        const displacement = Math.hypot(xy[2 * k] - uv[2 * k], xy[2 * k + 1] - uv[2 * k + 1]);
        if (locked) maxContactBand = Math.max(maxContactBand, displacement);
        if (ms === duration) maxReturn = Math.max(maxReturn, displacement);
      }
    }
  }
  assert(minRatio > 0, 'mesh flips during ' + action);
  assert(maxPin < 0.001 && maxContactBand < 0.001, 'finger contact drift during ' + action);
  assert(maxReturn < 0.001, 'end pose differs from rest');
  assert(
    Object.values(motion).every((n) => n > 0.5),
    'a material only followed its parent',
  );
  results.actions[action] = {
    samples: duration / 40 + 1,
    minSignedTriangleAreaRatio: rounded(minRatio),
    maxFingerPivotDriftPx: rounded(maxPin),
    maxAnchoredHandVertexDriftPx: rounded(maxContactBand),
    maxEndVertexDriftPx: rounded(maxReturn),
    maxJointDisplacementBeyondParentPx: Object.fromEntries(
      Object.entries(motion).map(([k, v]) => [k, rounded(v)]),
    ),
  };
}
const json = JSON.stringify(results, null, 2) + '\n';
if (process.argv.includes('--write'))
  await writeFile(new URL('verification.json', import.meta.url), json);
console.log(json);
