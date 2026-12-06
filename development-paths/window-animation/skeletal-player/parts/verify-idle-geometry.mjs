import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { idleDuration, idlePoseAt } from './idle.mjs';
import { poseAt } from './motion.mjs';
import { DirectGesture } from './direct.mjs';
import { meshFor, skinMesh } from './renderer.mjs';

const rig = JSON.parse(await readFile(new URL('assets/rig.json', import.meta.url)));
rig.bindPoints = Object.fromEntries(rig.bones.map(bone => [bone.id, bone.at]));
const neutral = poseAt(rig, 'head', 0);
const groups = ['hair', 'face', 'eyes', 'hands'];
const meshes = rig.layers.filter(layer => groups.includes(layer.group)).map(layer => {
  const mesh = meshFor(rig, layer);
  const rest = skinMesh(mesh, neutral);
  const triangles = mesh.triangles;
  const restAreas = [];
  for (let i = 0; i < triangles.length; i += 3) restAreas.push(area(rest, triangles, i));
  return { mesh, rest, restAreas, xy: new Float32Array(rest.length) };
});

function area(xy, triangles, i) {
  const a = 2 * triangles[i], b = 2 * triangles[i + 1], c = 2 * triangles[i + 2];
  return (xy[b] - xy[a]) * (xy[c + 1] - xy[a + 1]) - (xy[b + 1] - xy[a + 1]) * (xy[c] - xy[a]);
}

function maxTravel(a, b) {
  let peak = 0;
  for (let i = 0; i < a.length; i += 2) peak = Math.max(peak, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]));
  return peak;
}

function poseDifference(a, b) {
  return Math.max(...meshes.map(({ mesh }) => maxTravel(skinMesh(mesh, a), skinMesh(mesh, b))));
}

const intervalMs = 32;
const times = new Set([idleDuration, 2970, 7190, 9850, 12840, 13170]);
for (let t = 0; t < idleDuration; t += intervalMs) times.add(t);
const minAreaRatio = Object.fromEntries(groups.map(group => [group, 1]));
let maxHandBoneTravelPx = 0, maxHandVertexTravelPx = 0;
for (const t of times) {
  const pose = idlePoseAt(rig, t);
  for (const bone of pose.bones) {
    if (bone.group === 'hands') maxHandBoneTravelPx = Math.max(maxHandBoneTravelPx, maxTravel(bone.at, bone.point));
  }
  for (const { mesh, rest, restAreas, xy } of meshes) {
    skinMesh(mesh, pose, xy);
    const group = mesh.layer.group;
    if (group === 'hands') maxHandVertexTravelPx = Math.max(maxHandVertexTravelPx, maxTravel(xy, rest));
    for (let i = 0; i < mesh.triangles.length; i += 3) {
      const ratio = area(xy, mesh.triangles, i) / restAreas[i / 3];
      minAreaRatio[group] = Math.min(minAreaRatio[group], ratio);
    }
  }
}
assert(Object.values(minAreaRatio).every(value => value > 0.15), JSON.stringify(minAreaRatio));
assert(maxHandBoneTravelPx < 0.001 && maxHandVertexTravelPx < 0.001);

// Compare actual drawn mesh geometry, including the pupil artwork across its three plates.
const closed = idlePoseAt(rig, 2970);
assert.equal(closed.blink, 1);
assert(Math.abs(closed.gazeOffset[0]) > 3);
const direct = new DirectGesture(rig, false);
assert(direct.press(1, 'left', [345, 527], 2, 0, closed, { pointerType: 'mouse' }));
const demo = poseAt(rig, 'left', 0, closed, 0);
const handoffs = [direct.sample(0).pose, demo];
for (const pose of handoffs) {
  assert.equal(pose.blink, closed.blink);
  assert.deepEqual(pose.gazeOffset, closed.gazeOffset);
}
const handoffMaxTravelPx = Math.max(...handoffs.map(pose => poseDifference(closed, pose)));
assert(handoffMaxTravelPx < 0.001);
assert(poseDifference(idlePoseAt(rig, 0), neutral) < 0.001);
assert(idlePoseAt(rig, 1900).gazeOffset[0] * idlePoseAt(rig, idleDuration / 2 + 1900).gazeOffset[0] < 0);
const seamMaxTravelPxIn1Ms = Math.max(...[idleDuration / 2, idleDuration].map(t =>
  poseDifference(idlePoseAt(rig, t - 0.5), idlePoseAt(rig, t + 0.5))));
assert(seamMaxTravelPxIn1Ms < 0.04);
console.log(JSON.stringify({
  idleDuration, intervalMs, samples: times.size, minAreaRatio, maxHandBoneTravelPx,
  maxHandVertexTravelPx, handoffMaxTravelPx, seamMaxTravelPxIn1Ms,
}, null, 2));
