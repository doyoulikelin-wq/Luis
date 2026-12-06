// Replays real PointerEvents through the normal page; the capture only reads its two canvases.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.LUIS_PLAYWRIGHT_MODULE || 'playwright');
const url =
  process.env.LUIS_PARTS_URL ||
  'http://127.0.0.1:8774/development-paths/window-animation/skeletal-player/parts/index.html';
const browser = await chromium.launch({
  executablePath: process.env.LUIS_CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const scratch = await mkdtemp(join(tmpdir(), 'apricot-face-'));
const keys = [
  [0, 345, 527],
  [680, 345, 527],
  [1080, 309, 563],
  [1480, 331, 599],
  [1840, 387, 630],
  [2240, 466, 650],
  [2600, 471, 648],
  [2960, 538, 629],
  [3320, 592, 594],
  [3680, 611, 552],
  [4040, 597, 534],
  [4240, 597, 534],
  [4560, 467, 650],
  [5400, 467, 650],
  [5760, 473, 638],
  [6080, 467, 648],
  [6800, 467, 648],
];
function pointAt(ms) {
  let i = 1;
  while (i < keys.length - 1 && ms > keys[i][0]) i++;
  const a = keys[i - 1],
    b = keys[i],
    t = (ms - a[0]) / (b[0] - a[0]);
  // Do not ease at internal waypoints; the mouse passes continuously through them.
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

async function checkFeedback(page, box) {
  const position = (x, y) => [box.x + (x * box.width) / 948, box.y + (y * box.height) / 732];
  const read = () => page.evaluate(() => window.readTouchFeatures());
  const rest = await read();
  async function press(x, y) {
    await page.mouse.move(...position(x, y));
    await page.mouse.down();
  }
  async function release() {
    await page.mouse.up();
    await page.clock.runFor(240);
    assert.deepEqual(await read(), rest);
  }
  await press(465, 155);
  await page.clock.runFor(280);
  const head = await read();
  await page.mouse.move(...position(465, 203));
  await page.clock.runFor(280);
  const down = await read();
  assert(head.hairTop > rest.hairTop + 20 && head.hairWidth > rest.hairWidth + 14);
  assert(down.hairTop > head.hairTop + 2 && down.hairWidth > head.hairWidth);
  await release();

  await press(345, 527);
  await page.clock.runFor(64);
  const tap = await read();
  await page.clock.runFor(280);
  const hold = await read();
  const irisLoss = (frame, side) => 1 - frame.irisPixels[side] / rest.irisPixels[side];
  assert(irisLoss(hold, 0) > irisLoss(tap, 0) + 0.08);
  assert(irisLoss(hold, 0) > irisLoss(hold, 1) + 0.08);
  await page.mouse.move(...position(467, 650));
  await page.clock.runFor(260);
  const chin = await read();
  assert(irisLoss(chin, 0) < irisLoss(hold, 0) - 0.08);
  await page.mouse.move(...position(597, 534));
  await page.clock.runFor(260);
  const right = await read();
  assert(irisLoss(right, 1) > irisLoss(right, 0) + 0.08);
  await release();

  const outerLocks = [];
  for (const [lockX, nearEye] of [
    [130, 0],
    [805, 1],
  ]) {
    await press(lockX, 510);
    await page.clock.runFor(280);
    const frame = await read();
    assert(
      irisLoss(frame, nearEye) > irisLoss(frame, 1 - nearEye) + 0.03,
      'side lock did not move the near eye',
    );
    outerLocks.push(frame);
    await release();
  }

  const pen = await page.context().newCDPSession(page);
  const [x, y] = position(345, 527);
  const sample = { x, y, pointerType: 'pen', button: 'left', buttons: 1 };
  await pen.send('Input.dispatchMouseEvent', { ...sample, type: 'mousePressed', force: 0.2 });
  await page.clock.runFor(260);
  const soft = await read();
  await pen.send('Input.dispatchMouseEvent', { ...sample, type: 'mouseMoved', force: 0.85 });
  await page.clock.runFor(260);
  const firm = await read();
  assert(irisLoss(firm, 0) > irisLoss(soft, 0) + 0.07, 'stationary pen pressure did not reach the eye');
  await pen.send('Input.dispatchMouseEvent', { ...sample, type: 'mouseReleased', buttons: 0 });
  await page.clock.runFor(240);
  assert.deepEqual(await read(), rest);
  await pen.detach();
  return { rest, head, down, tap, hold, chin, right, outerLocks, soft, firm };
}

let encoder;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 880 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const stage = page.locator('.stage[data-ready=true]');
  await stage.waitFor();
  await page.locator('#idle').uncheck();
  await stage.scrollIntoViewIfNeeded();
  const box = await stage.boundingBox();
  // Image decoding and the initial WebGL presentation need the real browser
  // compositor. Freeze only the gesture clock once the interactive surface is ready.
  await page.clock.install({ time: new Date('2026-11-30T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-11-30T00:00:02Z'));
  await page.locator('#bones').evaluate((el) => {
    el.checked = true;
    el.dispatchEvent(new Event('change'));
  });
  await page.evaluate(async () => {
    const rig = await (await fetch('assets/rig.json')).json();
    const paint = document.getElementById('paint'),
      guides = document.getElementById('guides');
    const sx = rig.size[0] / 948,
      sy = rig.size[1] / 732;
    const stage = document.querySelector('.stage');
    const sheet = document.createElement('canvas');
    sheet.width = 1152;
    sheet.height = 552;
    const ctx = sheet.getContext('2d');
    const read = document.createElement('canvas');
    read.width = paint.width;
    read.height = paint.height;
    const rc = read.getContext('2d', { willReadFrequently: true });
    const font = '"Microsoft YaHei","PingFang SC",system-ui,sans-serif';
    const label = (s, x, y, size = 18, bold = false) => {
      ctx.fillStyle = '#49362c';
      ctx.font = (bold ? '600 ' : '400 ') + size + 'px ' + font;
      ctx.fillText(s, x, y);
    };
    const hash = (bytes) => {
      let n = 2166136261;
      for (const v of bytes) n = Math.imul(n ^ v, 16777619);
      return n >>> 0;
    };
    // Measure the red hair silhouette and olive irises in the displayed artwork.
    // Guides and the native pointer are on separate surfaces.
    window.readTouchFeatures = () => {
      rc.drawImage(paint, 0, 0);
      const { data, width } = rc.getImageData(0, 0, read.width, read.height);
      let hairTop = read.height,
        left = width,
        right = 0;
      const irisPixels = [0, 0];
      for (let y = 0; y < 625 * sy; y++) {
        for (let x = 0; x < width; x++) {
          const i = 4 * (y * width + x);
          const r = data[i],
            g = data[i + 1],
            b = data[i + 2];
          if (r > 38 && r > 1.35 * g && r > 1.4 * b) {
            hairTop = Math.min(hairTop, y);
            left = Math.min(left, x);
            right = Math.max(right, x);
          }
          if (x > 250 * sx && x < 690 * sx && y > 388 * sy && y < 530 * sy && g > r + 2 && g > b + 15)
            irisPixels[x < width / 2 ? 0 : 1]++;
        }
      }
      return { hairTop, hairWidth: right - left + 1, irisPixels };
    };
    window.readFaceFrame = (ms, checkPixels) => {
      ctx.fillStyle = '#f6f1e8';
      ctx.fillRect(0, 0, 1152, 552);
      label('杏栗 · 连续揉脸与摸下巴', 20, 39, 28, true);
      label((ms / 1000).toFixed(2) + ' 秒', 1040, 39, 20);
      const names = { left: '揉左脸', right: '揉右脸', chin: '摸下巴' };
      label('合成动作', 20, 80, 19, true);
      label('脸颊与下颌控制点', 590, 80, 19, true);
      label('方形为下巴支点', 937, 80, 15);
      ctx.drawImage(paint, 20, 94, 539, 416);
      for (const image of [paint, guides]) {
        ctx.drawImage(image, 229 * sx, 356 * sy, 485 * sx, 366 * sy, 590, 94, 542, 416);
      }
      label([names[stage.dataset.action], stage.dataset.phase].filter(Boolean).join(' · '), 20, 539, 18);
      const out = {
        zone: stage.dataset.action,
        phase: stage.dataset.phase,
        mode: stage.dataset.mode,
        jpeg: sheet.toDataURL('image/jpeg', 0.94).split(',')[1],
      };
      if (checkPixels) {
        rc.drawImage(paint, 0, 0);
        const data = rc.getImageData(0, 0, read.width, read.height).data;
        out.all = hash(data);
        out.rail = hash(data.subarray(rig.railY * read.width * 4));
      }
      return out;
    };
  });
  const directFeedback = await checkFeedback(page, box);
  const tempFilm = join(scratch, 'face-sweep.mp4');
  encoder = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      '25',
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      tempFilm,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const finished = once(encoder, 'close'),
    zones = [],
    samples = new Map();
  const measure = new Set([0, 680, 1480, 2240, 3680, 4480, 5040, 5360, 6760]);
  for (let ms = 0; ms < 6800; ms += 40) {
    const [x, y] = pointAt(ms);
    await page.mouse.move(box.x + (x * box.width) / 948, box.y + (y * box.height) / 732);
    if (ms === 320 || ms === 4640) await page.mouse.down();
    if (ms === 4120 || ms === 6320) await page.mouse.up();
    await page.clock.runFor(40);
    const f = await page.evaluate(([ms, read]) => window.readFaceFrame(ms, read), [ms, measure.has(ms)]);
    assert.equal(f.mode, 'direct');
    if (ms >= 400 && ms < 4080) {
      assert(['按住', '拖动'].includes(f.phase));
      if (zones.at(-1) !== f.zone) zones.push(f.zone);
    }
    if (measure.has(ms)) samples.set(ms, { all: f.all, rail: f.rail, zone: f.zone, phase: f.phase });
    if (!encoder.stdin.write(Buffer.from(f.jpeg, 'base64'))) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  const [code] = await finished;
  encoder = null;
  assert.equal(code, 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(zones, ['left', 'chin', 'right']);
  const baseline = samples.get(0);
  for (const sample of samples.values()) assert.equal(sample.rail, baseline.rail);
  for (const ms of [680, 1480, 2240, 3680, 5040]) assert.notEqual(samples.get(ms).all, baseline.all);
  for (const ms of [4480, 6760]) assert.equal(samples.get(ms).all, baseline.all);
  assert.equal(samples.get(5040).zone, 'chin');
  assert.equal(samples.get(5040).phase, '按住');
  assert.equal(samples.get(5040).all, samples.get(5360).all);
  await copyFile(tempFilm, new URL('face-sweep.mp4', import.meta.url));
  console.log(
    JSON.stringify({
      browser: browser.version(),
      frames: 170,
      seconds: 6.8,
      continuousZones: zones,
      chinHoldStable: true,
      sillStable: true,
      bothReleasesMatchNeutral: true,
      directFeedback,
    }),
  );
} finally {
  if (encoder) encoder.kill();
  await browser.close();
  await rm(scratch, { recursive: true, force: true });
}
