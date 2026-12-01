import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { DirectGesture } from './direct.mjs';
import { cheekTarget, faceLayout, faceRegion, facialContact, startZoneAt } from './face.mjs';
import { bindWeights, poseAt, poseFromDrives } from './motion.mjs';
import { meshFor, skinMesh } from './renderer.mjs';

const rig = JSON.parse(await readFile(new URL('assets/rig.json', import.meta.url)));
rig.bindPoints = Object.fromEntries(rig.bones.map((b) => [b.id, b.at]));
const f = faceLayout(rig),
  layer = rig.layers.find((l) => l.group === 'face'),
  mesh = meshFor(rig, layer);
const neutral = poseAt(rig, 'head', 0),
  rest = skinMesh(mesh, neutral),
  dest = new Float32Array(rest.length);
const depth = new Float32Array(mesh.vertices.length);
const rounded = (n) => +n.toFixed(4);
const src = ({ u, v }) => [f.x + u * f.d, f.y + v * f.d];
function localXY(pose, x, y) {
  const [a, b, c, d, tx, ty] = pose.byId.get('face').skin,
    det = a * d - b * c;
  return [(d * (x - tx) - c * (y - ty)) / det, (a * (y - ty) - b * (x - tx)) / det];
}
function sampleSkin(pose, site) {
  const [x, y] = src(site);
  let px = 0,
    py = 0,
    z = 0;
  for (const [id, w] of bindWeights(rig, layer, x, y)) {
    const bone = pose.byId.get(id),
      [a, b, c, d, tx, ty] = bone.skin;
    px += w * (a * x + c * y + tx);
    py += w * (b * x + d * y + ty);
    z += w * bone.depth;
  }
  const local = localXY(pose, px, py);
  return { dx: local[0] - x, dy: local[1] - y, depth: z };
}
function triangle(xy, a, b, c) {
  return (xy[b] - xy[a]) * (xy[c + 1] - xy[a + 1]) - (xy[b + 1] - xy[a + 1]) * (xy[c] - xy[a]);
}
const indices = Array.from(mesh.triangles, (n) => n * 2);
const areas = [];
for (let i = 0; i < indices.length; i += 3)
  areas.push(triangle(rest, indices[i], indices[i + 1], indices[i + 2]));
const core = mesh.vertices.flatMap(({ x, y }, i) =>
  Math.abs(x - f.x) < 0.18 * f.d && y > f.y + (f.chin - 0.15) * f.d ? [i] : [],
);
assert(core.length >= 25);
let minArea = 1,
  maxChin = 0,
  maxChinDepth = 0,
  worst;
function measure(pose, at) {
  skinMesh(mesh, pose, dest, depth);
  for (let i = 0; i < indices.length; i += 3) {
    const ratio = triangle(dest, indices[i], indices[i + 1], indices[i + 2]) / areas[i / 3];
    if (ratio < minArea) {
      minArea = ratio;
      worst = { ...at, vertex: [rest[indices[i]], rest[indices[i] + 1]].map(rounded) };
    }
  }
  for (const i of core) {
    const [x, y] = localXY(pose, dest[2 * i], dest[2 * i + 1]);
    maxChin = Math.max(maxChin, Math.hypot(x - mesh.vertices[i].x, y - mesh.vertices[i].y));
    maxChinDepth = Math.max(maxChinDepth, Math.abs(depth[i]));
  }
}
function fixedPose(site, x = 0, y = 0) {
  const drive = { x, y, p: 1 };
  return poseFromDrives(rig, 'face', {
    site,
    skin: drive,
    body: drive,
    lock: drive,
    eyes: drive,
    lips: drive,
    grip: drive,
  });
}
const eyeClosure = (pose, side) => 1 - pose.byId.get('eye' + side).local[4];
let peakEyeClosure = 0;
let stressPoses = 0;
for (let col = -9; col <= 9; col++)
  for (let row = 0; row <= 8; row++) {
    const site = { u: col * 0.108, v: 0.16 + row * 0.096 };
    for (let k = -1; k < 8; k++) {
      const x = k < 0 ? 0 : Math.cos((k * Math.PI) / 4),
        y = k < 0 ? 0 : Math.sin((k * Math.PI) / 4);
      const pose = fixedPose(site, x, y);
      measure(pose, { ...site, drag: [x, y].map(rounded) });
      const c = facialContact(rig, site);
      const follow = c.strength * (1 - 0.82 * c.chin);
      for (const [side, sign] of [
        ['Left', -1],
        ['Right', 1],
      ]) {
        const previousLimit = (0.06 + 0.21 * (0.5 + 0.5 * sign * c.side) * follow) * c.strength;
        const closure = eyeClosure(pose, side);
        assert(closure >= 0 && closure <= previousLimit + 1e-10, 'eye exceeded its former local limit');
        peakEyeClosure = Math.max(peakEyeClosure, closure);
      }
      stressPoses++;
    }
  }
const landmarks = Object.fromEntries(f.pads.map((p) => [p.id, p]));
const probes = {};
for (const id of [
  'cheekUpperLeft',
  'cheekOuterLeft',
  'jawOuterLeft',
  'jawInnerLeft',
  'jawInnerRight',
  'jawOuterRight',
  'cheekOuterRight',
  'cheekUpperRight',
]) {
  const at = landmarks[id],
    pose = fixedPose(at);
  const result = sampleSkin(pose, at);
  const remote = sampleSkin(pose, { u: -at.u, v: at.v });
  assert(result.depth < -2.0 && Math.hypot(result.dx, result.dy) > 3.5, id + ' lacks local indentation');
  assert(Math.abs(remote.depth) < Math.abs(result.depth) * 0.15, id + ' spreads too far across face');
  const deepest = f.pads.reduce((a, b) =>
    pose.byId.get(a.id).depth < pose.byId.get(b.id).depth ? a : b,
  );
  assert.equal(deepest.id, id, 'pressure did not move to the contact');
  probes[id] = { localXY: [result.dx, result.dy].map(rounded), depthPx: rounded(result.depth) };
  if (id.startsWith('jaw')) {
    // The builder puts this control .044 eye distances inside the sampled ink edge.
    const edge = sampleSkin(pose, { u: at.u, v: at.v + 0.04 });
    const inward = edge.dx * at.nx + edge.dy * at.ny;
    assert(inward > (id.startsWith('jawOuter') ? 7 : 2), 'jawline did not indent at ' + id);
    probes[id].contourIndentPx = rounded(inward);
  }
}
// Measure the centre of the actual skinned indentation at intermediate contacts,
// rather than inferring its motion from the identity of the strongest joint.
const centroids = [];
for (let step = 0; step <= 10; step++) {
  const a = landmarks.cheekUpperLeft,
    b = landmarks.jawOuterLeft,
    t = step / 10;
  const pose = fixedPose({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
  skinMesh(mesh, pose, dest, depth);
  let sum = 0,
    y = 0;
  for (let i = 0; i < depth.length; i++) {
    const w = Math.max(0, -depth[i]) ** 4;
    sum += w;
    y += w * mesh.vertices[i].y;
  }
  centroids.push(y / sum);
}
const travel = centroids.at(-1) - centroids[0];
assert(
  travel > 50 && centroids.slice(1).every((p, i) => p > centroids[i] && p - centroids[i] < 18),
  'dent sticks or jumps between pads',
);
const chin = { u: 0, v: f.chin - 0.045 },
  centre = fixedPose(chin);
const lowerResponse = ['cheekLowerLeft', 'cheekLowerRight'].map((id) =>
  sampleSkin(centre, landmarks[id]),
);
assert(lowerResponse.every((s) => s.dy < -2 && Math.abs(s.depth) < 0.001));
assert(lowerResponse[0].dx < 0 && lowerResponse[1].dx > 0);
assert(Math.abs(lowerResponse[0].dy - lowerResponse[1].dy) < 1);
const bias = fixedPose({ u: 0.13, v: chin.v }, 0.7, 0);
assert(sampleSkin(bias, landmarks.cheekLowerRight).dy < sampleSkin(bias, landmarks.cheekLowerLeft).dy);

const eyeProbes = {};
for (const [side, other, inward] of [
  ['Left', 'Right', 1],
  ['Right', 'Left', -1],
]) {
  const upper = landmarks['cheekUpper' + side];
  const held = fixedPose(upper);
  const near = eyeClosure(held, side);
  const far = eyeClosure(held, other);
  const jaw = eyeClosure(fixedPose(landmarks['jawOuter' + side]), side);
  const chinClosure = eyeClosure(centre, side);
  assert(near > jaw + 0.04 && jaw > chinClosure + 0.04 && near > 5 * far);
  const deeper = fixedPose(upper, inward),
    shallower = fixedPose(upper, -inward);
  assert(sampleSkin(deeper, upper).depth < sampleSkin(shallower, upper).depth);
  assert(
    eyeClosure(deeper, side) > eyeClosure(shallower, side) + 0.025,
    'eye ignored indentation depth',
  );
  eyeProbes[side] = Object.fromEntries(
    Object.entries({
      upperNear: near,
      upperFar: far,
      jaw,
      chin: chinClosure,
      inward: eyeClosure(deeper, side),
      outward: eyeClosure(shallower, side),
    }).map(([key, value]) => [key, rounded(100 * value)]),
  );
}

const upperPoint = src(landmarks.cheekUpperLeft);
const mouse = new DirectGesture(rig, false);
mouse.press(1, 'left', upperPoint, 2, 0, neutral, { pointerType: 'mouse', pressure: 0.5 });
const holdTimes = [64, 112, 240];
const mouseClosure = holdTimes.map((ms) => eyeClosure(mouse.sample(ms).pose, 'Left'));
assert(mouseClosure[0] > 0 && mouseClosure[0] < mouseClosure[1] && mouseClosure[1] < mouseClosure[2]);
assert.equal(mouseClosure[2], eyeClosure(mouse.sample(800).pose, 'Left'));
mouse.release(1, 800);
assert.equal(eyeClosure(mouse.sample(980).pose, 'Left'), 0);

const sensorLevels = [0.2, 0.55, 0.9, 0.35, 0];
const pen = new DirectGesture(rig, false);
pen.press(7, 'left', upperPoint, 2, 0, neutral, { pointerType: 'pen', pressure: sensorLevels[0] });
const penClosure = sensorLevels.map((pressure, i) => {
  pen.move(7, upperPoint, i * 360, neutral, { pointerType: 'pen', pressure });
  const pose = pen.sample(i * 360 + 280).pose;
  assert.equal(pose.phase, '按住', 'pressure alone started a drag');
  return eyeClosure(pose, 'Left');
});
for (let i = 0; i < sensorLevels.length; i++)
  assert(Math.abs(penClosure[i] - mouseClosure.at(-1) * sensorLevels[i]) < 0.0001);
pen.release(7, 1800);
assert(!pen.sample(1980).moving);

// Constant midpoint touch pressure follows the mouse curve. A later sensor
// reading at the same position takes over without a one-frame jump.
const touch = new DirectGesture(rig, false);
touch.press(3, 'left', upperPoint, 2, 0, neutral, { pointerType: 'touch', pressure: 0.5 });
const beforeForce = eyeClosure(touch.sample(64).pose, 'Left');
assert.equal(beforeForce, mouseClosure[0]);
touch.move(3, upperPoint, 64, neutral, { pointerType: 'touch', pressure: 0.25 });
assert(Math.abs(eyeClosure(touch.sample(64).pose, 'Left') - beforeForce) < 1e-10);
assert(Math.abs(eyeClosure(touch.sample(350).pose, 'Left') - 0.25 * mouseClosure[2]) < 1e-8);
touch.setReducedMotion(true);
touch.move(3, upperPoint, 400, neutral, { pointerType: 'touch', pressure: 0.5 });
assert(Math.abs(eyeClosure(touch.sample(400).pose, 'Left') - 0.5 * mouseClosure[2]) < 1e-8);
touch.release(3, 401);
assert.equal(eyeClosure(touch.sample(401).pose, 'Left'), 0);

// One pointer takes the long route along the mandible and back without releasing.
const path = [
  landmarks.cheekUpperLeft,
  landmarks.cheekOuterLeft,
  landmarks.jawOuterLeft,
  landmarks.jawInnerLeft,
  chin,
  landmarks.jawInnerRight,
  landmarks.jawOuterRight,
  landmarks.cheekOuterRight,
];
const route = [...path, ...path.slice(0, -1).reverse()],
  direct = new DirectGesture(rig, false);
direct.press(1, 'left', src(route[0]), 0, 0, neutral);
const labels = new Set();
let last = direct.sample(220).pose,
  peakStep = 0,
  clock = 220,
  count = 0;
for (let seg = 1; seg < route.length; seg++)
  for (let i = 1; i <= 20; i++) {
    const t = i / 20,
      p = route[seg - 1],
      q = route[seg];
    const site = { u: p.u + (q.u - p.u) * t, v: p.v + (q.v - p.v) * t };
    const [x, y] = src(site),
      [a, b, c, d, tx, ty] = last.byId.get('face').skin;
    clock += 1000 / 60;
    direct.move(1, [a * x + c * y + tx, b * x + d * y + ty], clock, last);
    const { pose } = direct.sample(clock);
    for (const pad of f.pads) {
      const before = last.byId.get(pad.id).local,
        after = pose.byId.get(pad.id).local;
      peakStep = Math.max(peakStep, Math.hypot(after[0] - before[0], after[1] - before[1]));
    }
    labels.add(direct.zone);
    measure(pose, { route: seg, frame: i });
    last = pose;
    count++;
  }
direct.release(1, clock);
const released = direct.sample(clock + 200);
assert.equal(released.moving, false);
const end = skinMesh(mesh, released.pose);
assert(end.every((x, i) => Math.abs(x - rest[i]) < 0.001));
assert.deepEqual([...labels].sort(), ['chin', 'left', 'right']);
assert.equal(faceRegion(f, chin), 'chin');
assert(peakStep < 4, 'abrupt control transfer in continuous drag: ' + peakStep);
assert(maxChin < 0.001 && maxChinDepth === 0, 'local chin shape changed');
assert(minArea > 0.15, 'compressed/flipped triangle: ' + JSON.stringify({ minArea, worst }));
let mirrorPairs = 0,
  sampledCheekStarts = 0,
  minPadIndent = Infinity;
for (let row = -44; row <= 22; row++) {
  for (let col = 0; col <= 40; col++) {
    const u = col / 20,
      v = row / 20;
    const left = startZoneAt(f, { u: -u, v }),
      right = startZoneAt(f, { u, v });
    assert.equal(right, left === 'left' ? 'right' : left, 'asymmetric start bounds');
    if (f.y + v * f.d >= rig.size[1] / 2) assert.notEqual(right, 'head');
    mirrorPairs++;
    if (right !== 'right') continue;
    for (const side of [-1, 1]) {
      const [x, y, reach] = cheekTarget(f, { u: side * u, v });
      assert.equal(reach, 1);
      const at = { u: x, v: y };
      assert.equal(faceRegion(f, at), side < 0 ? 'left' : 'right');
      const pose = fixedPose(at);
      const padIndent = Math.max(
        ...f.pads.filter((p) => p.sign === side).map((p) => -pose.byId.get(p.id).depth),
      );
      minPadIndent = Math.min(minPadIndent, padIndent);
      sampledCheekStarts++;
    }
  }
}
assert(minPadIndent > 4 && sampledCheekStarts > 1000, 'outer touch area did not engage cheek tissue');
assert.equal(cheekTarget(f, { u: 3, v: 0.4 })[2], 0, 'outside capture kept full cheek pressure');
const report = {
  sourcePx: rig.size,
  eyeDistancePx: f.d,
  facialPads: f.pads.length,
  startZones: {
    mirrorPairs,
    sampledCheekStarts,
    minStrongestSameSidePadIndentPx: rounded(minPadIndent),
    restBoundsPx: Object.fromEntries(
      Object.entries(f.startZones).map(([id, [left, top, right, bottom]]) => [
        id,
        [...src({ u: left, v: top }), ...src({ u: right, v: bottom })].map(rounded),
      ]),
    ),
  },
  stressPoses,
  movingContactSamples: count,
  rigidChinVertices: core.length,
  maxChinLocalDriftPx: rounded(maxChin),
  maxChinDepthPx: maxChinDepth,
  minFaceTriangleAreaRatio: rounded(minArea),
  peakPadStepAt60HzPx: rounded(peakStep),
  upperCheekToJawDentTravelPx: rounded(travel),
  upperToJawProbes: probes,
  centralChinLowerCheeks: lowerResponse.map((s) => [s.dx, s.dy].map(rounded)),
  eyes: {
    closurePercentAtFullPressure: eyeProbes,
    peakClosurePercentAcrossStressPoses: rounded(100 * peakEyeClosure),
    previousMaxPercent: 27,
    mouseHoldMs: holdTimes,
    mouseClosurePercent: mouseClosure.map((v) => rounded(100 * v)),
    stationaryPenPressure: sensorLevels,
    stationaryPenClosurePercent: penClosure.map((v) => rounded(100 * v)),
  },
  endIsRest: true,
};
const json = JSON.stringify(report, null, 2) + '\n';
if (process.argv.includes('--write'))
  await writeFile(new URL('face-contact-results.json', import.meta.url), json);
console.log(json);
