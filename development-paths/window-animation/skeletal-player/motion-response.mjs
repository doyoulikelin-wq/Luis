// Each incoming pointer delta is spread over a short, finite bell-shaped impulse.
// Integrating that impulse gives smootherstep. Sampling reads the analytical sum;
// the same event sequence therefore has the same pose on any display clock.
const zero = () => [0, 0, 0]; // normalized x, y, contact pressure
const step = u => u * u * u * (10 - 15 * u + 6 * u * u);
const slope = u => 30 * u * u * (1 - u) * (1 - u);
const fraction = (elapsed, span) => Math.max(0, Math.min(1, elapsed / span));

export class TissueResponse {
  constructor(span, releaseBias) {
    this.span = span;
    this.releaseBias = releaseBias;
    this.snap(zero());
  }

  snap(value) {
    this.goal = value;
    this.steps = [];
    this.carry = null;
  }

  read(time) {
    const value = [...this.goal], velocity = zero();
    let moving = false;
    for (const s of this.steps) {
      const u = fraction(time - s.at, s.span);
      if (u === 1) continue;
      moving = true;
      // Bias release within its shared deadline: contact relaxes first, then
      // the upper body and forelock. This time warp is monotone for |bias| < 1.
      const w = u + s.bias * u * (1 - u);
      const residual = step(w) - 1;
      const speed = slope(w) * (1 + s.bias * (1 - 2*u)) / s.span;
      for (let i = 0; i < value.length; i++) {
        value[i] += residual * s.delta[i];
        velocity[i] += speed * s.delta[i];
      }
    }
    if (this.carry) {
      const c = this.carry, u = fraction(time - c.at, c.span);
      if (u < 1) {
        moving = true;
        // Preserve launch velocity when a moving drag is released or caught.
        // The compact bump falls to zero with zero slope; it cannot ring.
        const displacement = c.span * u * (1 - u) ** 3;
        const speed = (1 - u) ** 2 * (1 - 4 * u);
        for (let i = 0; i < value.length; i++) {
          value[i] += c.velocity[i] * displacement;
          velocity[i] += c.velocity[i] * speed;
        }
      }
    }
    return {value, velocity, moving};
  }

  set(value, at, {restart, span, bias}) {
    if (span <= 0) return this.snap(value);
    if (restart) {
      const previous = this.read(at);
      this.snap(previous.value);
      const [vx, vy, vp] = previous.velocity;
      const speed = Math.hypot(vx * 570, vy * 475, vp * 10);
      if (speed > 1e-8) {
        // The maximum of u(1-u)^3 is 27/256. Limit residual travel to <0.85 design px.
        this.carry = {at, velocity: previous.velocity, span: Math.min(55, span, 8 / speed)};
      }
    }
    const delta = value.map((n, i) => n - this.goal[i]);
    if (delta.every(n => n === 0)) return;
    this.steps = this.steps.filter(s => at < s.at + s.span);
    this.steps.push({at, span, delta, bias});
    this.goal = value;
  }
}

const zones = ['head', 'left', 'right'];
const timings = {head: 72, left: 84, right: 84};
const xy = v => ({x: v[0], y: v[1]});

export class ContactResponse {
  constructor() {
    this.local = Object.fromEntries(zones.map(z => [z, new TissueResponse(timings[z], .42)]));
    this.body = Object.fromEntries(zones.map(z => [z, new TissueResponse(112, 0)]));
    this.fringe = new TissueResponse(142, -.32);
  }

  command(offsets, activeZone, time, restart, releaseMs, immediate) {
    for (const z of zones) {
      const target = [offsets[z].x, offsets[z].y, activeZone === z ? 1 : 0];
      const groups = [this.local[z], this.body[z]];
      if (z === 'head') groups.push(this.fringe);
      for (const group of groups) {
        group.set(target, time, {
          restart,
          span: immediate ? 0 : releaseMs ?? group.span,
          bias: releaseMs == null ? 0 : group.releaseBias,
        });
      }
    }
  }

  // Manual input interrupting a clip begins at the actual last submitted frame.
  adopt(frame) {
    for (const z of zones) {
      const p = frame.dynamics.pressure[z];
      const local = frame.offsets[z], body = frame.dynamics.body[z];
      this.local[z].snap([local.x, local.y, p]);
      this.body[z].snap([body.x, body.y, p]);
    }
    const f = frame.offsets.fringe;
    this.fringe.snap([f.x, f.y, frame.dynamics.pressure.head]);
  }

  read(time) {
    const offsets = {}, body = {}, pressure = {};
    const tip = this.fringe.read(time);
    let transitioning = tip.moving;
    for (const z of zones) {
      const local = this.local[z].read(time), trunk = this.body[z].read(time);
      offsets[z] = xy(local.value);
      body[z] = xy(trunk.value);
      pressure[z] = Math.min(1, Math.max(0, local.value[2]));
      transitioning ||= local.moving || trunk.moving;
    }
    offsets.fringe = xy(tip.value);
    return {offsets, dynamics: {pressure, body}, transitioning};
  }
}
