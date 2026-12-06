import { poseFromLocals } from './motion.mjs';

// Held targets in skull-local space. The gaze settles first, then the head follows
// with a smaller excursion. The final target and its derivatives meet the first.
const phraseDuration = 16800;
export const idleDuration = 2 * phraseDuration;
const firstLooks = [
  [630, -0.88, 0.05],
  [3480, -0.61, -0.13],
  [5250, 0.94, -0.06],
  [8080, 0.65, 0.13],
  [9920, 0.04, 0.94],
  [12180, -0.48, 0.49],
  [13970, 0, 0],
];
const secondLooks = [
  [920, 0.72, 0.11],
  [3860, 0.5, 0.47],
  [6120, -0.92, -0.04],
  [8710, -0.73, 0.08],
  [10940, -0.12, 0.74],
  [13580, 0, 0],
];
const firstBlinks = [2870, 7090, 9750, 12740, 13070];
const secondBlinks = [2140, 5660, 10380, 14790];
const emptyDepths = new Map();
const ease = t => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * u * (10 + u * (-15 + 6 * u));
};

function direction(looks, t, delay, duration) {
  let x = 0, y = 0;
  for (const [start, targetX, targetY] of looks) {
    if (t <= start + delay) break;
    const fraction = ease((t - start - delay) / duration);
    x += (targetX - x) * fraction;
    y += (targetY - y) * fraction;
  }
  return [x, y];
}

function eyelid(blinks, t) {
  for (const start of blinks) {
    const age = t - start;
    if (age < 0) break;
    if (age <= 245) return ease(age / 85) * (1 - ease((age - 108) / 137));
  }
  return 0;
}

export function idlePoseAt(rig, elapsedMs) {
  const elapsed = Math.max(0, elapsedMs);
  const cycle = elapsed % idleDuration;
  const t = cycle % phraseDuration;
  const looks = cycle < phraseDuration ? firstLooks : secondLooks;
  const blinks = cycle < phraseDuration ? firstBlinks : secondBlinks;
  const [gazeX, gazeY] = direction(looks, t, 0, 200);
  const [headX, headY] = direction(looks, t, 155, 760);
  const [trailingX, trailingY] = direction(looks, t, 320, 850);
  const fade = ease(elapsed / 740);
  // A 4.2 second breathing cycle runs continuously across gaze phrases.
  const phase = 2 * Math.PI * t / 4200;
  const breath = fade * Math.sin(phase + 0.14 * Math.sin(phase));
  const hair = fade * (Math.sin(phase - 0.33) + Math.sin(0.33));
  const d = rig.interocular;
  const locals = new Map();
  function set(id, x, y, angle = 0, scaleX = 1, scaleY = 1) {
    locals.set(id, [x * d, y * d, angle, scaleX, scaleY]);
  }
  set('chest', 0, -0.008 * breath, 0, 1 + 0.002 * breath, 1 + 0.005 * breath);
  set('head', 0.013 * headX, 0.012 * headY, 0.017 * headX);
  set('fringe', 0.001 * hair, 0.003 * hair, 0.009 * (trailingX - headX));
  const gazeOffset = [0.044 * gazeX * d, 0.022 * gazeY * d];
  for (const side of ['Left', 'Right']) {
    const sign = side === 'Left' ? -1 : 1;
    set('pupil' + side, gazeOffset[0] / d, gazeOffset[1] / d);
    set('lockRoot' + side, 0, 0.002 * hair, 0.019 * (trailingX - headX));
    set('lockTip' + side, 0.006 * (trailingX - headX), 0.003 * (trailingY - headY),
        0.003 * sign * hair + 0.015 * (trailingX - headX));
  }
  const pose = poseFromLocals(rig, locals, emptyDepths, eyelid(blinks, t), null, 1, gazeOffset);
  pose.phase = '待机';
  pose.pointer = null;
  return pose;
}
