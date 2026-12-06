// Drive the published page through its normal controls and sample the displayed WebGL canvas.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.LUIS_PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.LUIS_PARTS_URL ||
  'http://127.0.0.1:8774/development-paths/window-animation/skeletal-player/parts/index.html';
const write = process.argv.includes('--write');
const preview = write && process.env.LUIS_IDLE_FRAMES;
const fps = 25, durationMs = 12000, frameMs = 1000 / fps;

// Everything captured here comes from #paint. The nose highlight registers open-eye
// measurements to the face so skull translation cannot masquerade as a change of gaze.
async function cameraProbe() {
  const rig = await (await fetch('assets/rig.json')).json();
  const paint = document.querySelector('#paint');
  function surface(w, h) {
    return Object.assign(document.createElement('canvas'), { width: w, height: h });
  }
  const [w, h] = rig.size, plate = surface(w, h);
  const ctx = plate.getContext('2d', { willReadFrequently: true });
  const eyes = ['Left', 'Right'].map(side => rig.bones.find(b => b.id === 'eye' + side).at);
  async function sourcePixels(id) {
    const layer = rig.layers.find(l => l.id === id);
    const image = new Image();
    image.src = 'assets/' + layer.file;
    await image.decode();
    const layerCanvas = surface(image.width, image.height), lc = layerCanvas.getContext('2d');
    lc.drawImage(image, 0, 0);
    return { data: lc.getImageData(0, 0, image.width, image.height).data, layer };
  }
  const sources = await Promise.all(['lashLeft','lashRight'].map(sourcePixels));
  const handTexels = [];
  for (const { layer, data } of await Promise.all(['handLeft','handRight'].map(sourcePixels))) {
    const [x0, y0, x1] = layer.rect;
    for (let i = 0; i < data.length / 4; i++) {
      if (data[4 * i + 3] === 255)
        handTexels.push(4 * ((y0 + Math.floor(i / (x1 - x0))) * w + x0 + i % (x1 - x0)));
    }
  }
  function read(canvas = paint) {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(canvas, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  }
  let baseline, previous, neutralEyes;
  const still = surface(w, h);
  function neutral() {
    baseline = read();
    still.getContext('2d').drawImage(plate, 0, 0);
    neutralEyes = measureEyes(baseline);
  }
  function diff(a, b, start = 0) {
    let changed = 0, max = 0, sum = 0;
    for (let j = start; j < a.length; j += 4) {
      let local = 0;
      for (let k = 0; k < 4; k++) {
        const d = Math.abs(a[j + k] - b[j + k]); sum += d; local = Math.max(local, d);
      }
      if (local) changed++;
      max = Math.max(max, local);
    }
    return { changed, max, mean: +(sum / (a.length - start)).toFixed(5) };
  }
  function measureEyes(data) {
    return eyes.map(([cx, cy]) => {
      let iris = 0, white = 0, xSum = 0, ySum = 0;
      for (let y = Math.round(cy - 58); y < cy + 57; y++) {
        for (let x = Math.round(cx - 76); x < cx + 77; x++) {
          const i = 4 * (y * w + x), r = data[i], g = data[i + 1], b = data[i + 2];
          if (g > r + 2 && g > b + 15) { iris++; xSum += x; ySum += y; }
          if (r > 190 && g > 181 && b > 165 && Math.abs(r - g) < 20 && Math.abs(g - b) < 24) white++;
        }
      }
      return { iris, white, x: iris ? xSum / iris : null, y: iris ? ySum / iris : null };
    });
  }
  function changedHandPixels(data) {
    let count = 0;
    for (const i of handTexels)
      if (data[i] !== baseline[i] || data[i+1] !== baseline[i+1] ||
          data[i+2] !== baseline[i+2] || data[i+3] !== baseline[i+3]) count++;
    return count;
  }
  function noseShift(data) {
    let best = Infinity, shift;
    for (let dy = -14; dy <= 14; dy++)
      for (let dx = -18; dx <= 18; dx++) {
        let sad = 0;
        for (let y = 502; y <= 538; y += 2)
          for (let x = 450; x <= 485; x += 2) {
            const p = 4 * (y * w + x), q = 4 * ((y + dy) * w + x + dx);
            sad += Math.abs(data[q + 1] - baseline[p + 1]) + Math.abs(data[q + 2] - baseline[p + 2]);
          }
        if (sad < best) { best = sad; shift = [dx, dy]; }
      }
    return shift;
  }
  // Check individually identifiable source ink in the *old upper lid*, where a duplicated
  // open eyelid would remain even if the green iris underneath had been hidden.
  function oldUpperLash(data, [dx, dy]) {
    return sources.map(({ layer, data: lash }, side) => {
      const [x0, y0, x1] = layer.rect, [cx, cy] = eyes[side];
      let source = 0, residual = 0;
      for (let x = Math.round(cx - 24); x <= cx + 24; x++)
        for (let y = Math.round(cy - 61); y <= cy - 24; y++) {
          const at = 4 * ((y - y0) * (x1 - x0) + x - x0);
          if (lash[at + 3] < 220 || lash[at] >= 115 || lash[at + 1] >= 60) continue;
          source++;
          const p = 4 * ((y + dy) * w + x + dx);
          if (data[p] < 115 && data[p + 1] < 60) residual++;
        }
      return { source, residual };
    });
  }
  // Sweep the central 57 columns of each eye at partial closure. The lid is the
  // lower continuous brown ink stroke in this band; green ABOVE it is a ghost iris.
  function irisAboveLash(data, [dx, dy]) {
    return eyes.map(([cx, cy]) => {
      let columns = 0, leakingColumns = 0, irisPixels = 0;
      for (let x = Math.round(cx + dx) - 28; x <= Math.round(cx + dx) + 28; x++) {
        const top = Math.round(cy + dy - 65), bottom = Math.round(cy + dy + 12);
        let run = 0, lidTop = null;
        for (let y = top; y <= bottom; y++) {
          const p = 4 * (y * w + x), r = data[p], g = data[p + 1];
          if (r < 127 && g < 68 && r > 1.3 * g && r - g > 12) {
            if (++run === 3) lidTop = y - 2;
          } else run = 0;
        }
        if (lidTop === null) continue;
        columns++;
        let leaks = 0;
        for (let y = top; y < lidTop - 1; y++) {
          const p = 4 * (y * w + x), r = data[p], g = data[p + 1], b = data[p + 2];
          if (g > r + 2 && g > b + 15) leaks++;
        }
        if (leaks) { leakingColumns++; irisPixels += leaks; }
      }
      return { columns, leakingColumns, irisPixels };
    });
  }
  async function exactPoses() {
    // RAF can skip the half-closed instant. Inspect the same production mesh/material
    // draw at exact times in an independent WebGL canvas, alongside the live-page run.
    const { createPlayer } = await import(new URL('renderer.mjs', document.baseURI));
    const { idlePoseAt, idleDuration } = await import(new URL('idle.mjs', document.baseURI));
    const images = await Promise.all(rig.layers.map(async layer => {
      const image = new Image();
      image.src = 'assets/' + layer.file;
      await image.decode();
      return image;
    }));
    const target = surface(w, h), render = createPlayer(target, rig, images);
    const at = t => { render(idlePoseAt(rig, t)); return read(target); };
    const halfBlinks = [2910, 3045].map(t => {
      const data = at(t), eyes = measureEyes(data);
      return { t, irisPixels: eyes.map(e => e.iris), aboveLash: irisAboveLash(data, noseShift(data)) };
    });
    const full = at(2970), closedEyes = measureEyes(full);
    const fullBlink = { t: 2970, irisPixels: closedEyes.map(e => e.iris), scleraPixels: closedEyes.map(e => e.white),
      oldUpperLash: oldUpperLash(full, noseShift(full)) };
    const doubleBlink = [12840,13000,13170].map(t => ({ t, irisPixels: measureEyes(at(t)).map(e => e.iris) }));
    const t = idleDuration / 2 + 1750;
    const data = at(t), [dx, dy] = noseShift(data);
    const secondLook = { t, registeredIrisShiftPx: measureEyes(data).map((e, i) =>
      [+(e.x - neutralEyes[i].x - dx).toFixed(2), +(e.y - neutralEyes[i].y - dy).toFixed(2)]) };
    const seams = [idleDuration / 2, idleDuration].map(t => {
      const before = at(t - 1), after = at(t + 1);
      return { t, comparedIntervalMs: 2, ...diff(before, after) };
    });
    return { halfBlinks, fullBlink, doubleBlink, secondLook, seams };
  }
  const film = surface(1152, 622), fc = film.getContext('2d');
  function frame(ms, format) {
    const label = (text, x, y, size, weight = 500) => {
      fc.fillStyle = '#302922'; fc.font = weight + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      fc.fillText(text, x, y);
    };
    fc.fillStyle = '#f6f2eb'; fc.fillRect(0, 0, film.width, film.height);
    label('杏栗 · 待机', 20, 37, 25, 600);
    label((ms / 1000).toFixed(2) + ' 秒', 606, 37, 17);
    fc.drawImage(plate, 20, 54, 708, 547);
    const x = 748, width = 384;
    label('原图眼部', x, 115, 19);
    fc.drawImage(still, 236, 367, 458, 210, x, 132, width, 176);
    label('同帧待机眼部', x, 355, 19);
    fc.drawImage(plate, 236, 367, 458, 210, x, 372, width, 176);
    return film.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.96).split(',')[1];
  }
  return {
    neutral, exactPoses, mark() { previous = read(); },
    compare() { return diff(read(), previous); },
    againstNeutral() { return diff(read(), baseline); },
    sample({ detail = false, image, ms = 0 } = {}) {
      const data = read(), measurements = measureEyes(data);
      const dataset = document.querySelector('.stage').dataset;
      const result = { t: Number(dataset.idleTime), phase: dataset.phase, idle: dataset.idle,
        eyes: measurements, rail: diff(data, baseline, rig.railY * w * 4).changed,
        handSamples: handTexels.length, changedHandPixels: changedHandPixels(data) };
      if (detail) {
        const shift = noseShift(data);
        result.noseShift = shift;
        result.gaze = measurements.map(({ x, y }, i) => [
          x === null ? null : +(x - neutralEyes[i].x - shift[0]).toFixed(2),
          y === null ? null : +(y - neutralEyes[i].y - shift[1]).toFixed(2),
        ]);
        result.upperLash = oldUpperLash(data, shift);
      }
      if (image) result.frame = frame(ms, image);
      return result;
    },
  };
}

const browser = await chromium.launch({ executablePath: process.env.LUIS_CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'] });
// Keep the temporary movie on the same mount as its final name for atomic rename.
const scratch = write ? await mkdtemp(new URL('.idle-capture-', import.meta.url)) : null;
let encoder;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 880 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date('2026-12-06T12:00:00Z') });
  await page.goto(url);
  const stage = page.locator('.stage[data-ready=true]'), idle = page.locator('#idle');
  await stage.waitFor();
  assert(await idle.isChecked(), 'idle should be on by default');
  // Let the compositor decode and present the page before stopping the clock.
  await page.clock.pauseAt(new Date('2026-12-06T12:01:00Z'));
  await page.clock.runFor(1200);
  assert.equal(await stage.getAttribute('data-idle'), 'active');
  const probe = await page.evaluateHandle(cameraProbe);
  const act = (method, options) => probe.evaluate((p, [m, opts]) => p[m](opts), [method, options]);
  await idle.uncheck();
  await page.clock.runFor(400);
  await act('neutral');
  const rest = await act('sample', { detail: true });
  await page.clock.runFor(3000);
  assert.equal((await act('againstNeutral')).changed, 0, 'disabled idle moved neutral pixels');
  if (preview) await mkdir(preview, { recursive: true });

  const filmPath = write ? join(scratch, 'idle.mp4') : null;
  let finished;
  if (write) {
    encoder = spawn(process.env.FFMPEG || 'ffmpeg', ['-hide_banner','-loglevel','error',
      '-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-an','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',filmPath],
      { stdio: ['pipe','ignore','inherit'] });
    finished = once(encoder, 'close');
  }
  await idle.check();
  // Sample only after the delayed idle timeline has started. Its phase comes from the
  // actual displayed frame, which can be quantized by the browser's animation frames.
  for (let i = 0; await stage.getAttribute('data-idle') !== 'active'; i++) {
    assert(i < 60, 'default idle never started');
    await page.clock.runFor(20);
  }
  const targets = [['left',1700],['blink',2970],['right',6400],['down',11000]];
  const samples = [], views = {};
  for (let ms = 0; ms < durationMs; ms += frameMs) {
    if (ms) await page.clock.runFor(frameMs);
    const row = await act('sample', { ms, image: write ? 'jpeg' : undefined });
    assert(Number.isFinite(row.t), 'missing presented idle time');
    if (write && !encoder.stdin.write(Buffer.from(row.frame, 'base64'))) await once(encoder.stdin,'drain');
    delete row.frame;
    samples.push(row);
    for (const [name, target] of targets) {
      if (Math.abs(row.t - target) > 75 || (views[name] && Math.abs(views[name].t - target) <= Math.abs(row.t - target))) continue;
      const v = await act('sample', { ms, detail: true, image: preview ? 'png' : undefined });
      if (preview) { await writeFile(join(preview, name + '.png'), Buffer.from(v.frame,'base64')); delete v.frame; }
      views[name] = v;
    }
  }
  if (write) {
    encoder.stdin.end();
    const [code] = await finished;
    encoder = null;
    assert.equal(code, 0, 'FFmpeg failed');
  }
  const rail = Math.max(...samples.map(s => s.rail));
  const hands = Math.max(...samples.map(s => s.changedHandPixels));
  assert.equal(rail, 0, 'fixed finger and sill band moved');
  assert.equal(hands, 0, 'the hands shifted at idle');
  const closed = r => r.eyes.every((eye, i) => eye.iris < .025 * rest.eyes[i].iris);
  const blinkGroups = [];
  let open = true;
  for (const row of samples) {
    if (closed(row)) {
      if (open) blinkGroups.push([]);
      blinkGroups.at(-1).push(row.t); open = false;
    } else open = true;
  }
  assert(blinkGroups.length >= 2, 'expected separate visible blinks');
  assert(closed(views.blink), 'iris remains visible at full closure');
  for (const [i, eye] of views.blink.eyes.entries()) {
    assert(eye.white < rest.eyes[i].white * .18, 'open sclera remains visible');
    const ink = views.blink.upperLash[i];
    assert(ink.source > 100 && ink.residual < .15 * ink.source, 'original open upper lash remains');
  }
  for (const i of [0, 1]) {
    assert(views.left.gaze[i][0] < -1 && views.right.gaze[i][0] > 1, 'iris did not travel to both sides in registered face coordinates');
    assert(views.down.gaze[i][1] > 1, 'iris did not move down in registered face coordinates');
  }
  const exact = await act('exactPoses');
  assert(exact.fullBlink.irisPixels.every(n => n === 0) &&
    exact.fullBlink.oldUpperLash.every(e => e.residual === 0), 'closed eye retained iris or open eyelid ink');
  assert(exact.doubleBlink.every((sample, frame) => sample.irisPixels.every((n, i) =>
    frame === 1 ? n > .9 * rest.eyes[i].iris : n < .025 * rest.eyes[i].iris)), 'double blink did not reopen between closures');
  for (const half of exact.halfBlinks) {
    for (const [i, result] of half.aboveLash.entries()) {
      const visible = half.irisPixels[i] / rest.eyes[i].iris;
      assert(visible > .12 && visible < .9, 'partial-closure probe was open or shut');
      assert(result.columns >= 50 && result.irisPixels === 0,
        'iris leaked above the partial upper lid: ' + JSON.stringify({ t:half.t, eye:i, ...result }));
    }
  }
  assert(exact.secondLook.registeredIrisShiftPx.every(([x]) => x > 1), 'second phrase repeated the first look');
  assert(exact.seams.every(s => s.mean < .1), 'visible jump across phrase or loop boundary');

  // Grab a visibly closed face. The first touch frame must inherit the idle eyelids.
  await idle.uncheck();
  await idle.check();
  for (let i = 0; ; i++) {
    await page.clock.runFor(24);
    const row = await act('sample');
    if (row.idle === 'active' && closed(row)) break;
    assert(i < 230, 'could not press during the first blink');
  }
  await stage.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const box = await stage.boundingBox();
  await page.mouse.move(box.x + box.width * 345 / 948, box.y + box.height * 527 / 732);
  await act('mark');
  await page.mouse.down();
  await page.clock.runFor(16);
  const first = await act('sample'), firstDelta = await act('compare');
  assert.equal(first.phase, '按住');
  assert(first.eyes.every((e, i) => e.iris < rest.eyes[i].iris * .35), 'touch immediately reopened the blinking eyes');
  await page.clock.runFor(470);
  const pressedDelta = await act('compare');
  assert(pressedDelta.changed > 1000 && firstDelta.mean < pressedDelta.mean * .45, 'jump at contact onset');
  await act('mark');
  await page.clock.runFor(2000);
  assert.equal((await act('compare')).changed, 0, 'idle leaked into sustained touch');
  await page.mouse.up();
  await page.clock.runFor(290);
  assert.equal((await act('againstNeutral')).changed, 0, 'release did not reach neutral before idle resumed');
  await page.clock.runFor(2400);
  assert.equal(await stage.getAttribute('data-idle'), 'active');
  assert((await act('againstNeutral')).changed > 1000, 'idle did not visibly resume');

  await page.locator('button[data-action=head]').click();
  await page.clock.runFor(640);
  await page.locator('#play').click();
  await act('mark');
  await page.clock.runFor(3400);
  assert.equal((await act('compare')).changed, 0, 'paused demonstration continued moving');
  await page.locator('#interact').click();
  await page.clock.runFor(3000);
  assert.equal(await stage.getAttribute('data-idle'), 'active');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.runFor(400);
  assert.equal((await act('againstNeutral')).changed, 0, 'reduced motion did not restore neutral');
  await page.clock.runFor(3200);
  assert.equal((await act('againstNeutral')).changed, 0, 'reduced motion still animated');
  assert.deepEqual(errors, []);

  const report = { browser: browser.version(), viewport: [1200,880], sourcePx: [948,732],
    durationMs, fps, frames: samples.length,
    distinctPresentedTimes: new Set(samples.map(row => row.t)).size, fixedBandMaxChangedPixels: rail,
    opaqueHandTexels: rest.handSamples, maxChangedHandTexels: hands,
    closedSamplesMs: blinkGroups, exactPoses: exact, neutral: { eyes: rest.eyes, upperLash: rest.upperLash },
    moments: Object.fromEntries(Object.entries(views).map(([k, r]) => [k,
      { elapsedMs: r.t, irisPixels: r.eyes.map(e => e.iris), scleraPixels: r.eyes.map(e => e.white),
        noseShiftPx:r.noseShift, registeredIrisShiftPx:r.gaze, oldUpperLash:r.upperLash }])),
    contactFromClosedEyes: { firstFrameMeanRGBAError: firstDelta.mean,
      settledMeanRGBAError: pressedDelta.mean, firstFrameIrisPixels: first.eyes.map(e => e.iris) },
    stablePixels: { heldForMs:2000, neutralAfterReleaseMs:290, pausedForMs:3400, reducedMotionForMs:3200, disabledForMs:3000 },
    idleResumedAfterRelease:true, idleResumedAfterDemo:true };
  const json = JSON.stringify(report,null,2) + '\n';
  if (write) {
    await rename(filmPath, new URL('idle.mp4',import.meta.url));
    await writeFile(new URL('idle-results.json',import.meta.url),json);
  }
  console.log(json);
} finally {
  if (encoder) encoder.kill();
  await browser.close();
  if (scratch) await rm(scratch,{recursive:true,force:true});
}
