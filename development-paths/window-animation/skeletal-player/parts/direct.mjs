import { TissueResponse } from '../motion-response.mjs';
import { poseFromDrives } from './motion.mjs';
import { cheekTarget, faceLayout, faceRegion, siteAt } from './face.mjs';

// The shared response filter uses normalized x/y travel and a unit contact pressure.
const travelX = 23 / 570;
const travelY = 15 / 475;
const releaseMs = 180;
export const handoffMs = 105;
const shearLimit = 0.19;

function sensorPressure(event, previous) {
  if (!['pen', 'touch'].includes(event?.pointerType) || !Number.isFinite(event.pressure))
    return previous;
  // A touch screen without force sensing can report a constant 0.5 (or zero).
  // Use the mouse response until this contact reports a meaningful force sample.
  if (event.pointerType === 'touch' && previous === undefined && [0, 0.5].includes(event.pressure))
    return undefined;
  return Math.max(0, Math.min(1, event.pressure));
}

export class DirectGesture {
  constructor(rig, reducedMotion) {
    this.rig = rig;
    this.location = new TissueResponse(54, 0);
    this.filters = {
      skin: new TissueResponse(72, 0.42),
      body: new TissueResponse(112, 0),
      lock: new TissueResponse(142, -0.32),
      eyes: new TissueResponse(88, 0.22),
      lips: new TissueResponse(104, 0.12),
      grip: new TissueResponse(122, 0),
    };
    this.reducedMotion = reducedMotion;
    this.reset();
  }

  reset() {
    this.contact = null;
    this.previous = null;
    this.zone = 'head';
    this.kind = 'head';
    this.location.snap([0, 0, 0]);
    this.lastEvent = 0;
    for (const filter of Object.values(this.filters)) filter.snap([0, 0, 0]);
  }

  setReducedMotion(value) {
    this.reducedMotion = value;
    if (value) {
      this.previous = null;
      this.location.snap(this.location.goal);
      for (const filter of Object.values(this.filters)) filter.snap(filter.goal);
    }
  }

  carryPose(displayed, now) {
    if (!this.reducedMotion && displayed && displayed.phase !== '静息') {
      this.previous = displayed;
      this.handoffAt = now;
    }
  }

  returnToRest(displayed, now) {
    this.reset();
    this.zone = '';
    this.carryPose(displayed, now);
  }

  command(x, y, pressure, at, restart) {
    this.lastEvent = Math.max(at, this.lastEvent);
    const target = [x * travelX, y * travelY, pressure];
    const releasing = !this.contact;
    // Give a mouse tap a light onset. Subsequent drag samples retain their own
    // short response and do not restart the pressure rise when the goal is unchanged.
    const buildUp = restart && !releasing && this.kind === 'face' && this.contact.pressure === undefined;
    for (const filter of Object.values(this.filters)) {
      filter.set(target, this.lastEvent, {
        restart,
        span: this.reducedMotion ? 0 : releasing ? releaseMs : filter.span + (buildUp ? 136 : 0),
        bias: releasing ? filter.releaseBias : 0,
      });
    }
  }

  press(id, zone, point, slop, now, displayed, event) {
    if (this.contact || !zone) return false;
    this.reset();
    this.carryPose(displayed, now);
    this.zone = zone;
    this.kind = zone === 'head' ? 'head' : 'face';
    const site = siteAt(this.rig, point, displayed);
    if (this.kind === 'face') this.location.snap(cheekTarget(faceLayout(this.rig), site));
    const pressure = sensorPressure(event);
    this.contact = { id, origin: point, point, slop, site, x: 0, y: 0, pressure, dragging: false };
    this.command(0, 0, pressure ?? 1, now, true);
    return true;
  }

  move(id, point, now = performance.now(), displayed, event) {
    const c = this.contact;
    if (c?.id !== id) return;
    const pressure = sensorPressure(event, c.pressure);
    const acquiredSensor = c.pressure === undefined && pressure !== undefined;
    const moved = point[0] !== c.point[0] || point[1] !== c.point[1];
    c.point = point;
    const dx = point[0] - c.origin[0],
      dy = point[1] - c.origin[1];
    if (!moved || (!c.dragging && Math.hypot(dx, dy) < c.slop)) {
      if (pressure !== c.pressure) {
        c.pressure = pressure;
        this.command(c.x, c.y, pressure, now, acquiredSensor);
      }
      return;
    }
    c.dragging = true;
    c.pressure = pressure;
    const scale = this.rig.interocular;
    if (this.kind === 'head') {
      c.x = Math.tanh(dx / (0.43 * scale));
      c.y = Math.tanh(dy / (0.36 * scale));
    } else {
      // Accumulate only recent slip, so reversing a long stroke takes effect immediately.
      const site = siteAt(this.rig, point, displayed);
      const sx = c.x * shearLimit + site.u - c.site.u,
        sy = -c.y * shearLimit + site.v - c.site.v;
      const length = Math.max(shearLimit, Math.hypot(sx, sy));
      c.x = sx / length;
      c.y = -sy / length;
      c.site = site;
      this.location.set(cheekTarget(faceLayout(this.rig), site), now, {
        restart: false,
        span: this.reducedMotion ? 0 : this.location.span,
        bias: 0,
      });
    }
    this.command(c.x, c.y, pressure ?? 1, now, acquiredSensor);
  }

  release(id, now) {
    if (this.contact?.id !== id) return;
    this.contact = null;
    this.command(0, 0, 0, now, true);
  }

  sample(now) {
    now = Math.max(now, this.lastEvent);
    const cursor = this.kind === 'face' ? this.location.read(now) : null;
    const reach = cursor ? Math.max(0, Math.min(1, cursor.value[2])) : 1;
    let moving = cursor?.moving ?? false;
    const drives = {};
    for (const [name, filter] of Object.entries(this.filters)) {
      const state = filter.read(now);
      const [x, y, pressure] = state.value;
      drives[name] = {
        x: reach * Math.max(-1, Math.min(1, x / travelX)),
        y: reach * Math.max(-1, Math.min(1, y / travelY)),
        p: reach * Math.max(0, Math.min(1, pressure)),
      };
      if (this.kind === 'head') drives[name].verticalDrag = drives[name].y;
      moving ||= state.moving;
    }
    if (cursor) {
      drives.site = { u: cursor.value[0], v: cursor.value[1] };
      this.zone = faceRegion(faceLayout(this.rig), drives.site) ?? this.zone;
    }
    const progress = this.previous ? Math.max(0, Math.min(1, (now - this.handoffAt) / handoffMs)) : 1;
    if (progress >= 1) this.previous = null;
    moving ||= Boolean(this.previous);
    const blend = progress * progress * (3 - 2 * progress);
    const pose = poseFromDrives(this.rig, this.zone, drives, this.previous, blend);
    if (this.contact) pose.phase = this.contact.dragging ? '拖动' : '按住';
    else if (moving) pose.phase = this.zone ? '松手回位' : '回位';
    else pose.phase = '静息';
    pose.pointer = this.contact?.point ?? null;
    return { pose, moving };
  }
}
