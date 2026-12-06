// Facial contact lives in skull-local coordinates. One unit is the distance
// between the irises. Moving the head therefore does not move the dent across the skin.
const layouts = new WeakMap();
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
function ramp(low, high, value) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

export function faceLayout(rig) {
  if (layouts.has(rig)) return layouts.get(rig);
  const byId = new Map(rig.bones.map((b) => [b.id, b]));
  const d = rig.interocular,
    left = byId.get('eyeLeft').at,
    right = byId.get('eyeRight').at;
  const x = (left[0] + right[0]) / 2,
    y = (left[1] + right[1]) / 2;
  const chin = (byId.get('jaw').at[1] - y) / d + 0.035;
  const mouth = (byId.get('mouth').at[1] - y) / d;
  const pads = [];
  for (const b of rig.bones) {
    const sign = b.at[0] < x ? -1 : 1;
    // Older baked assets contain just the two cheek pads.
    const tissue =
      b.tissue ??
      (['cheekLeft', 'cheekRight'].includes(b.id)
        ? { radius: [0.31, 0.23], inward: [-sign, -0.15], chinShare: 0.6 }
        : null);
    if (!tissue) continue;
    pads.push({
      id: b.id,
      u: (b.at[0] - x) / d,
      v: (b.at[1] - y) / d,
      sign,
      rx: tissue.radius[0],
      ry: tissue.radius[1],
      nx: tissue.inward[0],
      ny: tissue.inward[1],
      chinShare: tissue.chinShare,
    });
  }
  const eyeSites = {
    Left: { u: (left[0] - x) / d, v: (left[1] - y) / d },
    Right: { u: (right[0] - x) / d, v: (right[1] - y) / d },
  };
  const crownToFringe = (byId.get('fringe').at[1] - byId.get('crown').at[1]) / d;
  const crownTop = (byId.get('crown').at[1] - y) / d - 0.22;
  const cheekInner = 0.52,
    cheekOuter = 1.8,
    cheekTop = -0.14,
    cheekBottom = chin + 0.035;
  // Start regions in the skull frame, mirrored about the midpoint of the eyes.
  const startZones = {
    head: [-1.7, crownTop, 1.7, -0.7],
    left: [-cheekOuter, cheekTop, -cheekInner, cheekBottom],
    right: [cheekInner, cheekTop, cheekOuter, cheekBottom],
    chin: [-0.34, chin - 0.2, 0.34, chin + 0.035],
  };
  const layout = { x, y, d, chin, mouth, pads, eyeSites, crownToFringe, startZones };
  layouts.set(rig, layout);
  return layout;
}

export function siteAt(rig, point, pose) {
  let [x, y] = point;
  if (pose) {
    const [a, b, c, d, tx, ty] = pose.byId.get('face').skin;
    const det = a * d - b * c,
      px = x - tx,
      py = y - ty;
    x = (d * px - c * py) / det;
    y = (a * py - b * px) / det;
  }
  const frame = faceLayout(rig);
  return { u: (x - frame.x) / frame.d, v: (y - frame.y) / frame.d };
}

export function startZoneAt(frame, { u, v }) {
  for (const [id, [left, top, right, bottom]] of Object.entries(frame.startZones)) {
    if (u < left || u > right || v < top || v > bottom) continue;
    if (id === 'chin') {
      const dy = (2 * v - top - bottom) / (bottom - top);
      if ((u / right) ** 2 + dy * dy > 1) continue;
    }
    return id;
  }
  return null;
}

// Route the outer eye and side locks to soft tissue on the same side. Along
// the jaw the cheek narrows toward the chin. Keep drag direction in pointer space.
export function cheekTarget(frame, { u, v }) {
  const [, top, outer, bottom] = frame.startZones.right;
  const side = Math.abs(u);
  const y = clamp(v, 0.21, frame.chin - 0.135 * ramp(0.36, 0.85, side));
  const edge = 0.8 + 0.07 * ramp(0.21, 0.41, y) - 0.42 * ramp(0.44, frame.chin - 0.11, y);
  const x = Math.sign(u) * Math.min(side, edge);
  // A captured pointer can leave the portrait and come back without a new press.
  const reach =
    (1 - ramp(outer, outer + 0.28, side)) *
    ramp(top - 0.22, top, v) *
    (1 - ramp(bottom, bottom + 0.2, v));
  return [x, y, reach];
}

export function chinWeight(frame, u, v) {
  return (1 - ramp(0.205, 0.5, Math.abs(u))) * ramp(frame.chin - 0.42, frame.chin - 0.165, v);
}

export function faceRegion(frame, { u, v }) {
  if (
    v < 0.115 ||
    v > frame.chin + 0.045 ||
    Math.abs(u) > 1.03 ||
    (Math.abs(u) < 0.18 && v < frame.mouth + 0.08)
  )
    return null;
  if (chinWeight(frame, u, v) > 0.48) return 'chin';
  return u < 0 ? 'left' : 'right';
}

export function skinWeights(rig, u, v) {
  const frame = faceLayout(rig);
  const chin = chinWeight(frame, u, v);
  const lipDistance = Math.hypot(u / 0.245, (v - frame.mouth) / 0.14);
  // The mouth is a separate plate. Give the skin beneath it a broad transition
  // so neighbouring cells can slide together without folding at the lip corners.
  const skin =
    (1 - chin) *
    ramp(0.09, 0.27, v) *
    (1 - ramp(0.83, 1.045, Math.abs(u))) *
    (0.33 + 0.67 * ramp(0.5, 1.75, lipDistance));
  const jaw = ramp(frame.chin - 0.5, frame.chin - 0.175, v);
  const weights = [],
    pads = frame.pads;
  let sum = 0;
  if (skin > 0)
    for (const pad of pads) {
      const bell = Math.exp(-(((u - pad.u) / pad.rx) ** 2 + ((v - pad.v) / pad.ry) ** 2));
      if (bell < 0.00005) continue;
      sum += bell;
      weights.push([pad.id, bell]);
    }
  const soft = skin * (1 - Math.exp(-2.15 * sum));
  for (const term of weights) term[1] *= soft / sum;
  weights.push(['jaw', (1 - soft) * jaw], ['face', (1 - soft) * (1 - jaw)]);
  return weights;
}

// Sample the skinned cheek at the contact point for the eyelid response.
// Dividing by applied pressure isolates depth changes due to stroke direction
// and tissue softness. The eye's own pressure filter supplies its onset and release.
export function relativeIndentation(rig, contact, pressure, depths) {
  if (!contact.strength || pressure <= 0) return 0;
  let depth = 0;
  for (const [id, weight] of skinWeights(rig, contact.u, contact.v))
    depth -= weight * (depths.get(id) ?? 0);
  return clamp(depth / (0.075 * rig.interocular * pressure), 0, 1);
}

export function eyeSensitivity(eye, contact, indentation) {
  const du = (contact.u - eye.u) / 0.78,
    dv = (contact.v - eye.v) / 0.72;
  const proximity = Math.exp(-(du * du + dv * dv));
  return (0.16 + 0.84 * proximity) * (0.3 + 0.7 * indentation);
}

export function facialContact(rig, site) {
  const frame = faceLayout(rig),
    { u, v } = site;
  return {
    u,
    v,
    chin: chinWeight(frame, u, v),
    side: 2 * ramp(-0.43, 0.43, u) - 1,
    strength:
      ramp(0.035, 0.165, v) *
      (1 - ramp(1.005, 1.25, Math.abs(u))) *
      (1 - ramp(frame.chin + 0.035, frame.chin + 0.25, v)),
  };
}

// The contact normal pushes skin inward, while a recent tangential stroke
// slides it along the jaw. Chin contact instead lifts the adjacent lower cheeks.
export function padMotion(pad, contact, drive) {
  const { u, v, chin, side, strength } = contact,
    { nx, ny, sign } = pad;
  const near = Math.exp(
    -0.8 * (((u - pad.u) / (pad.rx + 0.012)) ** 2 + ((v - pad.v) / (pad.ry + 0.015)) ** 2),
  );
  const load = strength * drive.p * (1 - chin) * near;
  const dx = drive.x,
    dy = -drive.y;
  const push = 0.125 * (1 + 0.36 * clamp(nx * dx + ny * dy, -1, 1));
  const slide = 0.058 * clamp(-ny * dx + nx * dy, -1, 1);
  const transfer = strength * drive.p * chin * pad.chinShare * (1 + sign * (0.42 * side + 0.23 * dx));
  return {
    x: load * (nx * push - ny * slide) + transfer * (sign * 0.016 + 0.012 * dx),
    y: load * (ny * push + nx * slide) + transfer * (-0.043 + 0.009 * dy),
    depth: -0.078 * load * (1 + 0.22 * clamp(nx * dx + ny * dy, -1, 1)),
  };
}
