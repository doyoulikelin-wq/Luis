import {
  eyeSensitivity,
  faceLayout,
  facialContact,
  padMotion,
  relativeIndentation,
  skinWeights,
} from './face.mjs';

// Distances in the fitted bind pose are source pixels. Timing is in milliseconds.
export const duration = 2800;
export const actions = ['head', 'left', 'right'];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};

function gesture(zone, ms, delay = 0) {
  const t = ms - delay;
  const p = smooth(140, 435, t) * (1 - smooth(2180, 2490, t));
  const forward = smooth(445, 1060, t);
  const backward = smooth(1260, 1870, t);
  const settle = smooth(1940, 2180, t);
  const sweep =
    zone === 'head'
      ? forward - 1.75 * backward + 0.23 * settle
      : forward - 1.15 * backward + 0.3 * settle;
  return {
    p,
    x: (zone === 'right' ? -1 : 1) * p * sweep,
    y: p * (smooth(470, 980, t) - 1.4 * smooth(1130, 1660, t) + 0.24 * settle),
  };
}

function affine(parent, x, y, dx, dy, angle, sx, sy) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const [a, b, e, f, tx, ty] = parent;
  return [
    (a * c + e * s) * sx,
    (b * c + f * s) * sx,
    (-a * s + e * c) * sy,
    (-b * s + f * c) * sy,
    tx + a * (x + dx) + e * (y + dy),
    ty + b * (x + dx) + f * (y + dy),
  ];
}

export function poseAt(rig, zone, ms, previous = null, blend = 1) {
  const skin = gesture(zone, ms);
  const site = { u: (zone === 'right' ? 0.67 : -0.67) + 0.14 * skin.x, v: 0.385 - 0.1 * skin.y };
  const pose = poseFromDrives(rig, zone, {
    site,
    skin,
    body: gesture(zone, ms, 42),
    lock: gesture(zone, ms, 112),
    eyes: gesture(zone, ms, 25),
    lips: gesture(zone, ms, 60),
    grip: gesture(zone, ms, 72),
  }, previous, blend);
  pose.phase = ms < 140 || ms >= 2620 ? '静息' : ms < 445 ? '按住' : ms < 2180 ? '拖动' : '松手回位';
  pose.pointer = null;
  if (ms >= 140 && ms < 2180) {
    if (zone === 'head') {
      const [x, y] = pose.byId.get('crown').point;
      pose.pointer = [x + 0.3 * skin.x * rig.interocular, y + 0.14 * rig.interocular];
    } else {
      const f = faceLayout(rig),
        x = f.x + site.u * f.d,
        y = f.y + site.v * f.d;
      const [a, b, c, d, tx, ty] = pose.byId.get('face').skin;
      pose.pointer = [a * x + c * y + tx, b * x + d * y + ty];
    }
  }
  return pose;
}

// Both authored gestures and live input drive the same joints in their parent frames.
export function poseFromDrives(
  rig,
  zone,
  { site, skin, body, lock, eyes, lips, grip },
  previous = null,
  blend = 1,
) {
  const d = rig.interocular,
    head = zone === 'head';
  const frame = faceLayout(rig);
  const contact = facialContact(rig, site ?? { u: zone === 'right' ? 0.65 : -0.65, v: 0.38 });
  const inward = -contact.side;
  const follow = head ? 1 : contact.strength * (1 - 0.82 * contact.chin);
  const transforms = new Map(),
    depths = new Map();
  function set(id, x = 0, y = 0, angle = 0, sx = 1, sy = 1) {
    transforms.set(id, [x * d, y * d, angle, sx, sy]);
  }
  set(
    'chest',
    head ? 0.005 * body.x : 0.01 * inward * body.p * follow,
    head ? 0.009 * body.p : 0.003 * body.p * follow,
  );
  set(
    'head',
    head ? 0.019 * body.x : 0.032 * body.x * follow,
    head ? 0.03 * body.p + 0.018 * (body.verticalDrag ?? 0) : -0.004 * body.p * follow,
    head ? 0.035 * body.x : 0.04 * body.x * follow,
  );
  // Flatten around the fringe line: the top descends much further than the
  // hair at the brow. Widening from the central part gives volume back at both temples.
  const hairLoad = head ? skin.p * (0.8 + 0.2 * clamp(skin.verticalDrag ?? skin.y, -1, 1)) : 0;
  const flatten = 0.055 * hairLoad;
  set(
    'crown',
    head ? 0.037 * skin.x : 0,
    head
      ? 0.043 * skin.p + 0.04 * (skin.verticalDrag ?? 0) + frame.crownToFringe * flatten
      : 0.006 * lock.p * follow,
    head ? 0.014 * skin.x : 0,
    1 + 0.036 * hairLoad,
    1 - flatten,
  );
  set(
    'fringe',
    head ? 0.074 * lock.x : 0.014 * lock.x * follow,
    head ? 0.035 * lock.p + 0.022 * (lock.verticalDrag ?? 0) : 0.006 * lock.y * follow,
    head ? -0.072 * lock.x : -0.014 * lock.x * follow,
  );

  // The mandible itself inherits the skull rigidly. Soft pads can slide along it
  // without moving or scaling the centre of the chin.
  for (const pad of frame.pads) {
    if (head) set(pad.id, -pad.sign * 0.009 * skin.p, 0.009 * skin.p);
    else {
      const displacement = padMotion(pad, contact, skin);
      set(pad.id, displacement.x, displacement.y);
      depths.set(pad.id, displacement.depth * d);
    }
  }
  const indentation = head ? 0 : relativeIndentation(rig, contact, skin.p, depths);
  set(
    'mouth',
    head ? 0.008 * lips.x : 0.035 * lips.x * follow,
    head ? -0.002 * lips.p : 0.009 * lips.y * follow,
    head ? 0 : -0.04 * inward * lips.p * follow,
  );
  set('lipMiddle', 0, (head ? 0.011 : 0.014 * follow) * lips.p);
  for (const [side, sign] of [
    ['Left', -1],
    ['Right', 1],
  ]) {
    const near = (0.5 + 0.5 * sign * contact.side) * follow;
    const strength = head ? 0.66 : (0.28 + 0.72 * near) * contact.strength;
    const eyeGain = head ? 1 : eyeSensitivity(frame.eyeSites[side], contact, indentation);
    const eyeLoad = eyes.p * eyeGain;
    set(
      'lockRoot' + side,
      head ? 0.023 * lock.x : (0.014 + 0.027 * near) * lock.x * follow,
      head ? 0.016 * lock.p : -0.009 * strength * lock.y,
      head ? -0.023 * lock.x : 0.026 * strength * lock.x,
    );
    set(
      'lockTip' + side,
      head ? 0.045 * lock.x + sign * 0.009 * lock.p : (0.021 + 0.027 * near) * lock.x * follow,
      head ? 0.022 * lock.p : -0.035 * strength * lock.y,
      head ? -0.027 * lock.x : 0.021 * strength * lock.x,
    );
    set(
      'eye' + side,
      0,
      head ? 0.01 * eyeLoad : -0.014 * strength * eyeLoad,
      head ? 0 : sign * 0.022 * strength * eyeLoad,
      1,
      1 - (head ? 0.17 : (0.06 + 0.21 * near) * contact.strength) * eyeLoad,
    );
    set(
      'pupil' + side,
      head ? 0.011 * eyes.x : -inward * 0.02 * eyeLoad * follow,
      head ? -0.014 * eyeLoad : (-0.004 * eyes.y * follow + 0.018 * contact.chin) * eyeLoad,
    );
    set('lid' + side, 0, (head ? 0.004 : (0.002 + 0.003 * near) * contact.strength) * eyeLoad);
    set(
      'lip' + side,
      sign * (head ? 0.017 : (0.006 + 0.015 * near) * contact.strength) * lips.p,
      -(head ? 0.018 : (0.008 + 0.021 * near) * contact.strength) * lips.p,
    );
    set(
      'knuckle' + side,
      head ? 0.004 * grip.x : 0.016 * strength * grip.x,
      (head ? 0.012 : 0.016 * strength) * grip.p,
      sign * 0.044 * strength * grip.p,
    );
    set('wrist' + side, head ? 0.007 * grip.x : 0.012 * strength * grip.x, -0.011 * strength * grip.p);
  }
  return poseFromLocals(rig, transforms, depths, 0, previous, blend);
}

// Idle and contact share the same bind frames and handoff, including the eyelid aperture.
export function poseFromLocals(rig, transforms, depths, blink, previous = null, blend = 1, gazeOffset = [0, 0]) {
  const neutral = [1, 0, 0, 1, 0, 0],
    identity = [0, 0, 0, 1, 1],
    byId = new Map();
  const bones = rig.bones.map((bone) => {
    const parent = byId.get(bone.parent);
    const [x, y] = bone.at,
      [px, py] = parent?.at ?? [0, 0];
    let local = transforms.get(bone.id) ?? identity;
    if (previous) {
      const from = previous.byId.get(bone.id).local;
      local = local.map((target, i) => from[i] + (target - from[i]) * blend);
    }
    const world = affine(parent?.world ?? neutral, x - px, y - py, ...local);
    const [a, b, c, f, tx, ty] = world;
    const pose = {
      ...bone,
      local,
      depth:
        (depths.get(bone.id) ?? 0) * blend + (previous?.byId.get(bone.id)?.depth ?? 0) * (1 - blend),
      world,
      point: [tx, ty],
      skin: [a, b, c, f, tx - a * x - c * y, ty - b * x - f * y],
    };
    byId.set(bone.id, pose);
    return pose;
  });
  const closure = previous ? (previous.blink ?? 0) * (1 - blend) + blink * blend : blink;
  if (previous?.gazeOffset) {
    gazeOffset = gazeOffset.map((value, i) => previous.gazeOffset[i] * (1 - blend) + value * blend);
  }
  return { bones, byId, blink: closure, gazeOffset };
}

// Each material binds only to joints in its own chain. Weights are computed once in rest coordinates.
export function bindWeights(rig, layer, x, y) {
  const d = rig.interocular,
    joint = rig.bindPoints,
    mid = joint.face[0];
  const u = (x - mid) / d,
    v = (y - (joint.eyeLeft[1] + joint.eyeRight[1]) / 2) / d;
  const side = u < 0 ? 'Left' : 'Right';
  const bell = (cx, cy, rx, ry) => Math.exp(-(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2));
  if (layer.group === 'stage') return [['root', 1]];
  if (layer.group === 'body') return [['chest', 1]];
  if (layer.group === 'hair') {
    const tip = smooth(-0.72, 0.46, v) * smooth(0.38, 1.12, Math.abs(u));
    const fringe = (1 - tip) * 0.95 * bell(-0.025, -0.65, 0.59, 0.94);
    const hinge = (1 - tip - fringe) * 0.66 * smooth(0.52, 1.22, Math.abs(u)) * smooth(-1.7, -0.42, v);
    return [
      ['crown', 1 - tip - fringe - hinge],
      ['fringe', fringe],
      ['lockRoot' + side, hinge],
      ['lockTip' + side, tip],
    ];
  }
  if (layer.group === 'face') return skinWeights(rig, u, v);
  if (layer.group === 'eyes') {
    const suffix = layer.id.endsWith('Left') ? 'Left' : 'Right';
    if (layer.id.startsWith('iris')) {
      const t = (y - layer.rect[1]) / (layer.rect[3] - layer.rect[1]);
      const w = smooth(0, 0.24, t) * (1 - smooth(0.76, 1, t));
      return [
        ['eye' + suffix, 1 - w],
        ['pupil' + suffix, w],
      ];
    }
    const id = layer.id.startsWith('lash') ? 'lid' : 'eye';
    return [[id + suffix, 1]];
  }
  if (layer.group === 'mouth') {
    const l = joint.lipLeft[0],
      r = joint.lipRight[0];
    const a = clamp((x - l) / (r - l), 0, 1) * 2 - 1,
      corner = Math.abs(a) ** 1.45;
    return [
      ['lipMiddle', 1 - corner],
      ['lip' + (a < 0 ? 'Left' : 'Right'), corner],
    ];
  }
  const suffix = layer.id.endsWith('Left') ? 'Left' : 'Right';
  const top = layer.rect[1],
    rise = 1 - smooth(top, rig.railY - 1, y);
  return [
    ['pin' + suffix, 1 - rise],
    ['knuckle' + suffix, rise * (1 - rise)],
    ['wrist' + suffix, rise * rise],
  ];
}
