// All coordinates in a character package are normalized against the clean
// presentation canvas. Input x and y, including the drag threshold, are CSS px.
const zoneIds = ['head', 'left', 'right'];
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const neutral = () => Object.fromEntries(zoneIds.map(id => [id, {x: 0, y: 0}]));
const smooth = t => t * t * (3 - 2 * t);

export function validateTouchZones(zones) {
  if (!Array.isArray(zones) || zones.length !== zoneIds.length) throw new Error('角色包需要头顶和左右脸三个触区');
  for (const id of zoneIds) {
    const zone = zones.find(item => item.id === id);
    if (!zone || !Array.isArray(zone.rect) || zone.rect.length !== 4 ||
      !Array.isArray(zone.anchor) || zone.anchor.length !== 2 ||
      [...zone.rect, ...zone.anchor].some(n => !Number.isFinite(n) || n < 0 || n > 1)) {
      throw new Error('触区坐标无效 · ' + id);
    }
    const [left, top, right, bottom] = zone.rect;
    if (left >= right || top >= bottom) throw new Error('触区矩形无效 · ' + id);
  }
  for (let i = 0; i < zones.length; i++) {
    const [l,t,r,b] = zones[i].rect;
    if (zones.slice(i+1).some(({rect:[x,y,u,v]}) => l <= u && x <= r && t <= v && y <= b)) {
      throw new Error('触区闭区间不能重叠');
    }
  }
  return zones;
}

export function hitZone(zones, u, v) {
  return zones.find(({rect:[l,t,r,b]}) => u >= l && u <= r && v >= t && v <= b)?.id ?? null;
}

export function dragThreshold(width, height) {
  return clamp(35 * Math.min(width, height) / 1000, 5, 12);
}

// No browser clock or DOM dependency. Pass times from the same monotonic clock.
// Each transition starts at the visible displacement, even during an earlier
// release. Old transitions have no callbacks that can supersede a new press.
export class WindowTouchModel {
  constructor(zones, {reducedMotion = false, touchReturnMs = 180} = {}) {
    this.zones = validateTouchZones(zones);
    if (!Number.isFinite(touchReturnMs) || touchReturnMs < 0) throw new Error('回位时长无效');
    this.touchReturnMs = touchReturnMs;
    this.reducedMotion = reducedMotion;
    this.reset();
  }

  reset() {
    this.contact = null;
    this.target = neutral();
    this.transition = null;
  }

  sample(now) {
    const t = this.transition;
    const fraction = !t || this.reducedMotion ? 1 : clamp((now - t.start) / t.duration, 0, 1);
    let offsets = this.target;
    if (fraction < 1) {
      const f = smooth(fraction);
      offsets = Object.fromEntries(zoneIds.map(id => [id, {
        x: t.from[id].x + (this.target[id].x - t.from[id].x) * f,
        y: t.from[id].y + (this.target[id].y - t.from[id].y) * f,
      }]));
    }
    const c = this.contact;
    const phase = c ? (c.zone ? (c.dragging ? 'drag' : 'press') : 'outside')
      : (fraction < 1 ? 'release' : 'idle');
    return {phase, zone:c?.zone ?? null, contact:c, offsets, transitioning:fraction < 1};
  }

  down(id, x, y, rect, now) {
    if (this.contact || rect.width <= 0 || rect.height <= 0) return false;
    const previous = this.sample(now);
    const u = (x - rect.left) / rect.width, v = (y - rect.top) / rect.height;
    const zone = hitZone(this.zones, u, v);
    this.contact = {id, zone, originX:x, originY:y, x, y, u, v, width:rect.width, height:rect.height,
      threshold:dragThreshold(rect.width, rect.height), distance:0, dragging:false};
    this.transition = previous.transitioning ? {start:now, duration:90, from:previous.offsets} : null;
    this.target = neutral();
    this.move(id, x, y);
    return true;
  }

  move(id, x, y) {
    return this.moveWithThreshold(id,x,y,this.contact?.threshold);
  }

  moveWithThreshold(id, x, y, threshold) {
    const c = this.contact;
    if (!c || c.id !== id) return false;
    const dx = x - c.originX, dy = y - c.originY;
    c.x = x; c.y = y; c.distance = Math.hypot(dx, dy);
    if (!c.zone) return true;
    if (c.distance >= threshold) c.dragging = true;
    const active = c.dragging && c.distance > 0 ? Math.max(0, 1 - threshold / c.distance) : 0;
    const head = c.zone === 'head';
    const push = head ? 0 : (c.zone === 'left' ? 10 : -10);
    this.target[c.zone] = {
      x: (push + (head ? 23 : 16) * Math.tanh(dx * active / (.10 * c.width))) / 570,
      y: ((head ? 9 : 1.8) + (head ? 15 : 10) * Math.tanh(dy * active / (.085 * c.height))) / 475,
    };
    return true;
  }

  up(id, now) {
    const c = this.contact;
    if (!c || c.id !== id) return false;
    const {offsets, transitioning} = this.sample(now);
    this.target = neutral();
    this.transition = (c.zone || transitioning) && !this.reducedMotion && this.touchReturnMs > 0
      ? {from:offsets,start:now,duration:this.touchReturnMs} : null;
    this.contact = null;
    return true;
  }
}

// Pointer ownership is scoped to this surface. Trusted native Touch releases
// and the capture watchdog recover if the browser omits a pointer notification.
export function bindWindowTouch(surface, model, notify) {
  const events = new AbortController();
  const signal = events.signal;
  let owner = null, watch = 0, returned = false;
  const newTouches = new Set();
  function forgetOwner() {
    const prior = owner;
    owner = null;
    cancelAnimationFrame(watch);
    if (prior && surface.hasPointerCapture?.(prior.id)) surface.releasePointerCapture(prior.id);
  }
  function finish() {
    if (!owner) return;
    model.up(owner.id, performance.now());
    forgetOwner(); notify();
  }
  function reset() {
    forgetOwner(); newTouches.clear(); model.reset(); notify();
  }
  function checkCapture() {
    if (!owner?.captured) return;
    if (!surface.hasPointerCapture(owner.id)) finish();
    else watch = requestAnimationFrame(checkCapture);
  }
  window.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') newTouches.add(e.pointerId);
    if (e.isPrimary && e.pointerType === 'touch') returned = false;
  }, {capture:true, signal});
  surface.addEventListener('pointerdown', e => {
    const firstAfterReturn = returned && e.pointerType === 'touch' && newTouches.size === 1;
    if (e.button !== 0 || (!e.isPrimary && !firstAfterReturn)) return;
    if (owner?.captured && !surface.hasPointerCapture(owner.id)) finish();
    const now = performance.now();
    if (!model.down(e.pointerId,e.clientX,e.clientY,surface.getBoundingClientRect(),now,e)) return;
    owner = {id:e.pointerId, type:e.pointerType, x:e.clientX, y:e.clientY, captured:false, lastAt:now};
    try {
      surface.setPointerCapture(e.pointerId);
      owner.captured = surface.hasPointerCapture(e.pointerId);
    } catch { /* Window listeners also support uncaptured pointers. */ }
    if (owner.captured) watch = requestAnimationFrame(checkCapture);
    if (e.cancelable) e.preventDefault();
    notify();
  }, {signal});
  window.addEventListener('pointermove', e => {
    if (!owner || e.pointerId !== owner.id) return;
    // Latch threshold crossings even if a coalesced path returns to its origin.
    const samples = e.getCoalescedEvents?.() ?? [];
    const now = Math.max(owner.lastAt, performance.now());
    for (const p of samples) {
      // The browser's event clock may use a different origin. Only use the time
      // difference within this batch, bounded by the last input and dispatch time.
      const age = e.timeStamp - p.timeStamp;
      if (Number.isFinite(age) && age >= 0) owner.lastAt = Math.max(owner.lastAt, now - age);
      model.move(owner.id,p.clientX,p.clientY,owner.lastAt,p);
    }
    model.move(owner.id,e.clientX,e.clientY,now,e);
    owner.lastAt = now;
    notify();
  }, {signal});
  window.addEventListener('pointerup', e => {
    newTouches.delete(e.pointerId);
    if (owner?.id !== e.pointerId) return;
    model.move(e.pointerId,e.clientX,e.clientY); finish();
  }, {signal});
  window.addEventListener('pointercancel', e => {
    newTouches.delete(e.pointerId);
    if (owner?.id === e.pointerId) finish();
  }, {signal});
  surface.addEventListener('lostpointercapture', e => {
    if (owner?.id === e.pointerId && !surface.hasPointerCapture(e.pointerId)) finish();
  }, {signal});
  const native = {capture:true, passive:true, signal};
  window.addEventListener('touchstart', e => {
    if (!e.isTrusted || owner?.type !== 'touch' || owner.nativeId !== undefined) return;
    const matched = Array.from(e.changedTouches).filter(t => surface.contains(t.target) &&
      Math.abs(t.clientX-owner.x) < 1 && Math.abs(t.clientY-owner.y) < 1);
    if (matched.length === 1) owner.nativeId = matched[0].identifier;
  }, native);
  function nativeEnd(e) {
    if (!e.isTrusted || owner?.type !== 'touch') return;
    const lift = Array.from(e.changedTouches).find(t => t.identifier === owner.nativeId);
    if (!lift && e.touches.length) return;
    if (lift && e.type === 'touchend') model.move(owner.id,lift.clientX,lift.clientY);
    newTouches.delete(owner.id); finish();
  }
  window.addEventListener('touchend', nativeEnd, native);
  window.addEventListener('touchcancel', nativeEnd, native);
  surface.addEventListener('contextmenu', e => e.preventDefault(), {signal});
  window.addEventListener('blur', reset, {signal});
  window.addEventListener('pagehide', reset, {signal});
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }, {signal});
  window.addEventListener('pageshow', e => { if (e.persisted) { reset(); returned = true; } }, {signal});
  return () => { events.abort(); forgetOwner(); model.reset(); };
}

// Both the local touch view and the continuation recorder must present the same
// layer composite. A legacy character provides only its neutral portrait.
export async function createCharacterTouchRenderer(canvas,image,character,manifestURL) {
  if (!character.layerBundle) return createTouchRenderer(canvas,image,character.touchZones);
  const {loadLayerRig,createLayerRenderer}=await import('./layering/layer-renderer.mjs');
  const rig=await loadLayerRig(new URL(character.layerBundle,manifestURL));
  const {width,height}=canvas;
  if(rig.width!==width || rig.height!==height) throw new Error('图层与角色画布尺寸不符');
  const composite=createLayerRenderer(canvas,rig);
  composite();
  let previous=null;
  return offsets=>{
    const pixels=Object.fromEntries(zoneIds.map(id=>[id,[offsets[id].x*width,offsets[id].y*height]]));
    if (previous && zoneIds.every(id=>previous[id][0]===pixels[id][0] && previous[id][1]===pixels[id][1])) return false;
    composite({offsets:pixels});
    previous=pixels;
    return true;
  };
}

// Displace a small patch around each anchor using inverse bilinear sampling.
// Weight tapers to zero at the boundary and at the hand/sill protection line.
// The original full-size image is kept as the base for every draw.
export function createTouchRenderer(canvas, image, zones, {fixedFromV = .849} = {}) {
  if (image.naturalWidth !== canvas.width || image.naturalHeight !== canvas.height) {
    throw new Error('静息母版与清单画布尺寸不一致');
  }
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (!ctx) throw new Error('浏览器无法打开角色画布');
  const {width:w, height:h} = canvas;
  ctx.drawImage(image,0,0);
  const original = ctx.getImageData(0,0,w,h);
  const src = original.data;
  const patches = zones.map(zone => {
    const head = zone.id === 'head';
    const [u,v] = zone.anchor;
    const cx=u*w, cy=v*h;
    const rx=w*(head ? 139 : 57)/570, ry=h*(head ? 103 : 43)/475;
    const x0=clamp(Math.floor(cx-rx),0,w-1), x1=clamp(Math.ceil(cx+rx),x0+1,w);
    const y0=clamp(Math.floor(cy-ry),0,h-1), y1=clamp(Math.ceil(cy+ry),y0+1,h);
    const buffer = ctx.createImageData(x1-x0,y1-y0);
    const weights = new Float32Array(buffer.width*buffer.height);
    for (let y=y0; y<y1; y++) {
      const fixed = clamp((fixedFromV - y/h) / .019, 0, 1);
      for (let x=x0; x<x1; x++) {
        const radial=clamp(1-((x-cx)/rx)**2-((y-cy)/ry)**2,0,1);
        weights[(y-y0)*buffer.width+x-x0] = smooth(radial) * fixed;
      }
    }
    return {zone:zone.id, x0, y0, buffer, weights};
  });
  let last = null;
  return function draw(offsets) {
    const key = zoneIds.flatMap(id => [offsets[id].x, offsets[id].y]);
    if (last && key.every((n,i) => n === last[i])) return false;
    last = key;
    // Accumulate the displacement fields before sampling. A custom character
    // may have overlapping influence patches even when its input zones do not.
    const active = patches.filter(p => offsets[p.zone].x || offsets[p.zone].y);
    ctx.putImageData(original,0,0);
    for (const {x0,y0,buffer} of active) {
      for (let j=0; j<buffer.height; j++) for (let i=0; i<buffer.width; i++) {
        const x=x0+i, y=y0+j;
        let dx=0, dy=0;
        for (const p of active) {
          const px=x-p.x0, py=y-p.y0;
          if (px<0||py<0||px>=p.buffer.width||py>=p.buffer.height) continue;
          const f=p.weights[py*p.buffer.width+px];
          dx+=offsets[p.zone].x*w*f; dy+=offsets[p.zone].y*h*f;
        }
        const sx=clamp(x-dx,0,w-1), sy=clamp(y-dy,0,h-1);
        const ix=Math.floor(sx), iy=Math.floor(sy), fx=sx-ix, fy=sy-iy;
        const a=4*(iy*w+ix), b=4*(iy*w+Math.min(ix+1,w-1));
        const row = iy+1<h ? 4*w : 0;
        const dest=4*(j*buffer.width+i);
        for (let k=0; k<4; k++) buffer.data[dest+k] =
          (src[a+k]*(1-fx)+src[b+k]*fx)*(1-fy)+(src[a+row+k]*(1-fx)+src[b+row+k]*fx)*fy;
      }
      ctx.putImageData(buffer,x0,y0);
    }
    return true;
  };
}
