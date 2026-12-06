import { actions, duration, poseAt } from './motion.mjs';
import { idleDuration, idlePoseAt } from './idle.mjs';
import { createPlayer, drawGuides, partNames } from './renderer.mjs';
import { bindWindowTouch } from '../../touch.mjs';
import { DirectGesture, handoffMs } from './direct.mjs';

const get = (id) => document.getElementById(id);
const stage = document.querySelector('.stage'),
  slider = get('time'),
  play = get('play');
const actionNames = { head: '摸头', left: '揉左脸', right: '揉右脸', chin: '摸下巴' };
const buttons = [...document.querySelectorAll('button[data-action], button[data-view]')];
for (const button of buttons) button.disabled = true;
const rigURL = new URL('assets/rig.json', import.meta.url);
const idleDelayMs = 760;
const idleFrameMs = 1000 / 30;

async function init() {
  const response = await fetch(rigURL);
  if (!response.ok) throw Error('无法读取分层骨架。');
  const rig = await response.json();
  async function load(file) {
    const image = new Image();
    image.src = new URL(file, rigURL).href;
    await image.decode();
    return image;
  }
  const images = await Promise.all(rig.layers.map((layer) => load(layer.file)));
  const solo = Object.fromEntries(
    await Promise.all(
      rig.layers.filter((l) => l.soloFile).map(async (l) => [l.id, await load(l.soloFile)]),
    ),
  );
  let draw = createPlayer(get('paint'), rig, images, solo);
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const direct = new DirectGesture(rig, motionPreference.matches);
  const idleSwitch = get('idle');
  const interact = get('interact');
  let wantsIdle = new URLSearchParams(location.search).get('idle') !== 'off';
  let idleStart = null, idleTimer = 0, suspendedAt = null;
  let demoHandoff = null;
  let mode = 'direct',
    action = 'all',
    view = 'all',
    time = 0,
    from = 0,
    raf = 0;
  let lastPose,
    lastDrawnAt,
    camera,
    ready = true;
  function length() {
    return action === 'all' ? duration * actions.length : duration;
  }
  function schedule() {
    clearTimeout(idleTimer);
    idleTimer = 0;
    if (raf || !ready || document.hidden) return;
    raf = requestAnimationFrame((now) => {
      raf = 0;
      // Compare presentation timestamps on the same clock. A small rounding
      // allowance keeps a 60 Hz screen on every other vsync instead of every third.
      if (idleStart !== null && lastPose?.phase === '待机' && now - lastDrawnAt < idleFrameMs - 0.7) {
        schedule();
        return;
      }
      show(now);
    });
  }
  // Sleep through the quiet interval after release. A new press wakes immediately.
  function scheduleIdle(delay) {
    clearTimeout(idleTimer);
    if (ready && !document.hidden) idleTimer = setTimeout(schedule, delay);
  }
  function show(now = performance.now()) {
    if (!ready || document.hidden) return;
    let zone,
      pose,
      moving = false;
    let idleState = 'off', idleElapsed = 0;
    if (mode === 'direct') {
      // Once the return has settled, avoid resampling all six pressure filters
      // for every idle frame. A new press or control change clears idleStart.
      if (idleStart === null) {
        const frame = direct.sample(now);
        pose = frame.pose;
        moving = frame.moving;
        if (idleSwitch.checked && !moving && !direct.contact) idleStart = now + idleDelayMs;
      }
      if (idleStart !== null) {
        idleElapsed = now - idleStart;
        idleState = idleElapsed >= 0 ? 'active' : 'waiting';
        pose = idleElapsed >= 0 ? idlePoseAt(rig, idleElapsed) : (pose ?? lastPose);
      }
      zone = ['静息', '待机'].includes(pose.phase) ? '' : direct.zone;
    } else {
      if (mode === 'playing') {
        time = Math.max(0, Math.min(length(), now - from));
        if (time >= length()) mode = 'paused';
      }
      const section = action === 'all' ? Math.min(actions.length - 1, Math.floor(time / duration)) : 0;
      zone = action === 'all' ? actions[section] : action;
      let blend = 1;
      if (demoHandoff) {
        const u = Math.max(0, Math.min(1, (time - demoHandoff.time) / handoffMs));
        blend = u * u * (3 - 2 * u);
        if (u === 1) demoHandoff = null;
      }
      pose = poseAt(rig, zone, time - section * duration, demoHandoff?.pose, blend);
      if (demoHandoff) pose.phase = '切换';
    }
    lastPose = pose;
    lastDrawnAt = now;
    camera = draw(pose, view);
    const zones = get('zones').checked;
    get('zone-key').hidden = !zones || !['all', 'hair', 'face'].includes(view);
    drawGuides(get('guides'), rig, pose, camera, view, {
      bones: get('bones').checked,
      pointer: get('point').checked,
      zones,
      soloPointer: mode === 'direct',
    });
    const maximum = String(length()), position = String(Math.round(time));
    if (slider.max !== maximum) slider.max = maximum;
    if (slider.value !== position) slider.value = position;
    const clockText = (time / 1000).toFixed(2) + ' / ' + (length() / 1000).toFixed(2) + ' 秒';
    if (get('clock').value !== clockText) get('clock').value = clockText;
    let status = pose.phase === '静息' ? '等待触摸' : pose.phase;
    if (zone) status = actionNames[zone] + ' · ' + pose.phase;
    if (!zone && !['all', 'hair', 'face'].includes(view)) status += ' · 切回合成可触摸';
    if (mode !== 'direct') status = '示范 · ' + status;
    status += ' · ' + partNames[view];
    if (get('status').value !== status) get('status').value = status;
    const state = {
      mode,
      view,
      solo: String(view !== 'all'),
      idle: idleState,
      idleTime: String(idleState === 'active' ? Math.round(idleElapsed % idleDuration) : 0),
      action: zone,
      phase: pose.phase,
      moving: String(moving || mode === 'playing' || idleState === 'active'),
    };
    for (const [key, value] of Object.entries(state)) {
      if (stage.dataset[key] !== value) stage.dataset[key] = value;
    }
    const playLabel = mode === 'playing' ? '暂停' : '播放示范';
    if (play.textContent !== playLabel) play.textContent = playLabel;
    interact.hidden = mode === 'direct';
    if (mode === 'playing' || moving || idleState === 'active') schedule();
    else if (idleState === 'waiting') scheduleIdle(-idleElapsed);
  }
  function sourcePoint(x, y, rect = stage.getBoundingClientRect()) {
    return [
      camera[0] + ((x - rect.left) * camera[2]) / rect.width,
      camera[1] + ((y - rect.top) * camera[3]) / rect.height,
    ];
  }
  function selectAction() {
    for (const button of buttons.filter((b) => b.dataset.action))
      button.setAttribute('aria-pressed', String(mode !== 'direct' && button.dataset.action === action));
  }
  const input = {
    down(id, x, y, rect, now, event) {
      if (!ready || !lastPose || !rect.width || !rect.height) return false;
      const point = sourcePoint(x, y, rect);
      const zone = draw.pick(lastPose, view, point);
      if (!direct.press(id, zone, point, (2 * camera[2]) / rect.width, now, lastPose, event))
        return false;
      idleStart = null;
      demoHandoff = null;
      mode = 'direct';
      time = 0;
      selectAction();
      show(now);
      return true;
    },
    move(id, x, y, now, event) {
      if (direct.contact?.id === id) direct.move(id, sourcePoint(x, y), now, lastPose, event);
    },
    up(id, now) {
      direct.release(id, now);
    },
    reset() {
      direct.reset();
      delete stage.dataset.hit;
    },
  };
  let unbind = bindWindowTouch(stage, input, schedule);
  function clearInput() {
    if (direct.contact) {
      unbind();
      unbind = bindWindowTouch(stage, input, schedule);
    } else input.reset();
  }
  stage.addEventListener('pointermove', (e) => {
    if (ready && !e.buttons && e.pointerType !== 'touch') {
      stage.dataset.hit = draw.pick(lastPose, view, sourcePoint(e.clientX, e.clientY)) ?? '';
    }
  });
  stage.addEventListener('pointerleave', () => {
    delete stage.dataset.hit;
  });
  function syncIdleSwitch() {
    idleSwitch.disabled = motionPreference.matches;
    idleSwitch.checked = wantsIdle && !motionPreference.matches;
    get('idle-reduced').hidden = !motionPreference.matches;
    if (motionPreference.matches) idleSwitch.setAttribute('aria-describedby', 'idle-reduced');
    else idleSwitch.removeAttribute('aria-describedby');
  }
  idleSwitch.onchange = () => {
    const now = performance.now();
    wantsIdle = idleSwitch.checked;
    if (idleStart !== null && lastPose.phase === '待机') direct.returnToRest(lastPose, now);
    idleStart = null;
    clearTimeout(idleTimer);
    show(now);
  };
  motionPreference.addEventListener('change', (e) => {
    direct.setReducedMotion(e.matches);
    syncIdleSwitch();
    idleStart = null;
    schedule();
  });

  function start(newClip = false) {
    const now = performance.now();
    const resuming = mode === 'paused' && !newClip && time < length();
    if (!resuming) {
      time = 0;
      demoHandoff = !motionPreference.matches && lastPose && lastPose.phase !== '静息' ? {pose: lastPose, time} : null;
    }
    clearInput();
    idleStart = null;
    clearTimeout(idleTimer);
    from = now - time;
    mode = 'playing';
    selectAction();
    show(now);
  }
  play.onclick = () => {
    if (mode !== 'playing') return start();
    mode = 'paused';
    show();
  };
  slider.oninput = () => {
    clearInput();
    clearTimeout(idleTimer);
    idleStart = null;
    demoHandoff = null;
    mode = 'paused';
    time = Number(slider.value);
    selectAction();
    show();
  };
  for (const button of buttons)
    button.onclick = () => {
      if (button.dataset.action) {
        action = button.dataset.action;
        start(true);
      } else {
        view = button.dataset.view;
        delete stage.dataset.hit;
        for (const item of document.querySelectorAll('[data-view][aria-pressed]'))
          item.setAttribute('aria-pressed', String(item === button));
        show();
      }
    };
  interact.onclick = () => {
    const now = performance.now();
    direct.returnToRest(lastPose, now);
    demoHandoff = null;
    mode = 'direct';
    time = 0;
    selectAction();
    show(now);
  };
  get('bones').onchange = () => show();
  get('point').onchange = () => show();
  get('zones').onchange = () => show();
  function suspend() {
    // Resume on the frame that was actually painted, even if the tab went
    // into the background between two throttled frames in a fast blink.
    suspendedAt ??= idleStart !== null && lastPose?.phase === '待机' ? lastDrawnAt : performance.now();
    if (mode === 'playing') mode = 'paused';
    clearTimeout(idleTimer);
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function resume() {
    if (document.hidden || !ready) return;
    const now = performance.now();
    if (idleStart !== null && suspendedAt !== null) idleStart += now - suspendedAt;
    suspendedAt = null;
    show(now);
  }
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume());
  get('paint').addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    suspend();
    ready = false;
    clearInput();
    stage.dataset.ready = 'false';
  });
  get('paint').addEventListener('webglcontextrestored', () => {
    draw = createPlayer(get('paint'), rig, images, solo);
    ready = true;
    resume();
    stage.dataset.ready = 'true';
  });
  syncIdleSwitch();
  selectAction();
  show();
  stage.dataset.ready = 'true';
  for (const el of [...buttons, play, slider]) el.disabled = false;
}
init().catch((error) => {
  get('status').value = error.message;
});
