import { actions, duration, poseAt } from './motion.mjs';
import { createPlayer, drawGuides, partNames } from './renderer.mjs';
import { bindWindowTouch } from '../../touch.mjs';
import { DirectGesture } from './direct.mjs';

const get = (id) => document.getElementById(id);
const stage = document.querySelector('.stage'),
  slider = get('time'),
  play = get('play');
const actionNames = { head: '摸头', left: '揉左脸', right: '揉右脸', chin: '摸下巴' };
const buttons = [...document.querySelectorAll('aside button')];
for (const button of buttons) button.disabled = true;
const rigURL = new URL('assets/rig.json', import.meta.url);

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
  let mode = 'direct',
    action = 'all',
    view = 'all',
    time = 0,
    from = 0,
    raf = 0;
  let lastPose,
    camera,
    ready = true;
  function length() {
    return action === 'all' ? duration * actions.length : duration;
  }
  function schedule() {
    if (raf || !ready || document.hidden) return;
    raf = requestAnimationFrame((now) => {
      raf = 0;
      show(now);
    });
  }
  function show(now = performance.now()) {
    if (!ready) return;
    let zone,
      pose,
      moving = false;
    if (mode === 'direct') {
      const frame = direct.sample(now);
      pose = frame.pose;
      moving = frame.moving;
      zone = pose.phase === '静息' ? '' : direct.zone;
    } else {
      if (mode === 'playing') {
        time = Math.max(0, Math.min(length(), now - from));
        if (time >= length()) mode = 'paused';
      }
      const section = action === 'all' ? Math.min(actions.length - 1, Math.floor(time / duration)) : 0;
      zone = action === 'all' ? actions[section] : action;
      pose = poseAt(rig, zone, time - section * duration);
    }
    lastPose = pose;
    camera = draw(pose, view);
    const zones = get('zones').checked;
    get('zone-key').hidden = !zones || !['all', 'hair', 'face'].includes(view);
    drawGuides(get('guides'), rig, pose, camera, view, {
      bones: get('bones').checked,
      pointer: get('point').checked,
      zones,
      soloPointer: mode === 'direct',
    });
    slider.max = String(length());
    slider.value = String(Math.round(time));
    get('clock').value = (time / 1000).toFixed(2) + ' / ' + (length() / 1000).toFixed(2) + ' 秒';
    let status = zone ? actionNames[zone] + ' · ' + pose.phase : '等待触摸';
    if (!zone && !['all', 'hair', 'face'].includes(view)) status = '切回合成，可直接摸头或揉脸';
    if (mode !== 'direct') status = '示范 · ' + status;
    status += ' · ' + partNames[view];
    if (get('status').value !== status) get('status').value = status;
    stage.dataset.solo = String(view !== 'all');
    Object.assign(stage.dataset, {
      mode,
      view,
      action: zone,
      phase: pose.phase,
      moving: String(moving || mode === 'playing'),
    });
    play.textContent = mode === 'playing' ? '暂停' : '播放示范';
    if (mode === 'playing' || moving) schedule();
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
      mode = 'direct';
      time = 0;
      selectAction();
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
  motionPreference.addEventListener('change', (e) => {
    direct.setReducedMotion(e.matches);
    schedule();
  });

  function start() {
    clearInput();
    if (mode === 'direct' || time >= length()) time = 0;
    from = performance.now() - time;
    mode = 'playing';
    selectAction();
    show();
  }
  play.onclick = () => {
    if (mode !== 'playing') return start();
    time = Math.min(length(), performance.now() - from);
    mode = 'paused';
    show();
  };
  slider.oninput = () => {
    clearInput();
    mode = 'paused';
    time = Number(slider.value);
    selectAction();
    show();
  };
  for (const button of buttons)
    button.onclick = () => {
      if (button.dataset.action) {
        action = button.dataset.action;
        time = 0;
        start();
      } else {
        view = button.dataset.view;
        delete stage.dataset.hit;
        for (const item of document.querySelectorAll('[data-view][aria-pressed]'))
          item.setAttribute('aria-pressed', String(item === button));
        show();
      }
    };
  get('bones').onchange = () => show();
  get('point').onchange = () => show();
  get('zones').onchange = () => show();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (mode === 'playing') {
        time = Math.min(length(), performance.now() - from);
        mode = 'paused';
      }
      cancelAnimationFrame(raf);
      raf = 0;
    } else schedule();
  });
  get('paint').addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    ready = false;
    clearInput();
    if (mode === 'playing') mode = 'paused';
    cancelAnimationFrame(raf);
    raf = 0;
    stage.dataset.ready = 'false';
  });
  get('paint').addEventListener('webglcontextrestored', () => {
    draw = createPlayer(get('paint'), rig, images, solo);
    ready = true;
    show();
    stage.dataset.ready = 'true';
  });
  selectAction();
  show();
  stage.dataset.ready = 'true';
  for (const el of [...buttons, play, slider]) el.disabled = false;
}
init().catch((error) => {
  get('status').value = error.message;
});
