// Run the local static server first. This exports the same meshes and poses used by the player.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile, mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.LUIS_PLAYWRIGHT_MODULE || 'playwright');
const url =
  process.env.LUIS_PARTS_URL ||
  'http://127.0.0.1:8774/development-paths/window-animation/skeletal-player/parts/';
const browser = await chromium.launch({
  executablePath: process.env.LUIS_CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const scratch = await mkdtemp(join(tmpdir(), 'apricot-parts-film-'));
const target = (name) => new URL(name, import.meta.url);
let encoder;
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.locator('.stage[data-ready=true]').waitFor();
  await page.locator('#idle').uncheck();
  // Normal controls must preserve the chosen frame when switching material or skeleton.
  await page.locator('button[data-action=left]').click();
  await page.locator('#time').evaluate((s) => {
    s.value = '1080';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  for (const group of ['hair', 'face', 'eyes', 'mouth', 'hands', 'all']) {
    await page.locator('button[data-view=' + group + ']').click();
    assert.equal(await page.locator('.stage').getAttribute('data-view'), group);
    assert.equal(await page.locator('#time').inputValue(), '1080');
  }
  await page.locator('#bones').check();
  const observations = await page.evaluate(async () => {
    const { actions, duration, poseAt } = await import('./motion.mjs');
    const { createPlayer, drawGuides, partNames } = await import('./renderer.mjs');
    const rig = await (await fetch('assets/rig.json')).json();
    const image = async (src) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      return i;
    };
    const images = await Promise.all(rig.layers.map((l) => image('assets/' + l.file)));
    const solo = Object.fromEntries(
      await Promise.all(
        rig.layers
          .filter((l) => l.soloFile)
          .map(async (l) => [l.id, await image('assets/' + l.soloFile)]),
      ),
    );
    const original = await image('../reference-skin/source.png');
    const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const [w, h] = rig.size,
      skin = make(w, h),
      guides = make(w, h),
      pixels = make(w, h);
    const read = pixels.getContext('2d', { willReadFrequently: true }),
      draw = createPlayer(skin, rig, images, solo);
    const groups = ['hair', 'face', 'eyes', 'mouth', 'hands'];
    const actionNames = { head: '摸头', left: '揉画面左脸', right: '揉画面右脸' };
    const type = '"Microsoft YaHei","PingFang SC",system-ui,sans-serif';
    function label(ctx, text, x, y, size, bold = false, color = '#413128') {
      ctx.font = (bold ? '600 ' : '400 ') + size + 'px ' + type;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    }
    function backdrop(ctx, w, h) {
      ctx.fillStyle = '#f6f1e8';
      ctx.fillRect(0, 0, w, h);
    }
    function plate(ctx, x, y, w, h) {
      ctx.fillStyle = '#3b4041';
      ctx.fillRect(x, y, w, h);
    }
    function fit(ctx, img, x, y, bw, bh, sx = 0, sy = 0, sw = img.width, sh = img.height) {
      const k = Math.min(bw / sw, bh / sh);
      ctx.drawImage(img, sx, sy, sw, sh, x + (bw - sw * k) / 2, y + (bh - sh * k) / 2, sw * k, sh * k);
    }
    // Trim the camera's empty vertical margins for wide features such as eyes and hands.
    function cutout(ctx, group, pose, x, y, bw, bh) {
      const cam = draw(pose, group);
      const plates = rig.layers.filter((l) => l.group === group);
      let l = Math.min(...plates.map((v) => v.rect[0])),
        r = Math.max(...plates.map((v) => v.rect[2]));
      let t = Math.min(...plates.map((v) => v.rect[1])),
        b = Math.max(...plates.map((v) => v.rect[3]));
      if (group === 'hair') {
        l = 0;
        r = w;
        t = 0;
        b = h;
      }
      const dx = group === 'mouth' ? 15 : 12,
        dy = group === 'mouth' ? 9 : 16;
      const cropX = Math.max(0, ((l - dx - cam[0]) * w) / cam[2]),
        cropY = Math.max(0, ((t - dy - cam[1]) * h) / cam[3]);
      const endX = Math.min(w, ((r + dx - cam[0]) * w) / cam[2]),
        endY = Math.min(h, ((b + dy - cam[1]) * h) / cam[3]);
      plate(ctx, x, y, bw, bh);
      fit(ctx, skin, x + 5, y + 5, bw - 10, bh - 10, cropX, cropY, endX - cropX, endY - cropY);
    }
    const neutral = poseAt(rig, 'head', 0);
    const board = make(1296, 784),
      bc = board.getContext('2d');
    backdrop(bc, board.width, board.height);
    label(bc, '杏栗的原图与动作部件', 24, 40, 29, true);
    const cards = ['original', ...groups];
    const subtitles = [
      '948 × 732',
      '前后发、刘海、鬓发',
      '脸底、双颊、下颌',
      '眼白、虹膜、睫线',
      '嘴线、双侧嘴角',
      '手腕、指节、固定指腹',
    ];
    for (const [i, part] of cards.entries()) {
      const x = 24 + (i % 3) * 422,
        y = 57 + Math.floor(i / 3) * 359;
      label(bc, part === 'original' ? '趴窗原图' : partNames[part], x, y + 25, 23, true);
      label(bc, subtitles[i], x + 115, y + 24, 17, false, '#715f51');
      if (part === 'original') {
        plate(bc, x, y + 37, 404, 304);
        fit(bc, original, x, y + 37, 404, 304);
      } else cutout(bc, part, neutral, x, y + 37, 404, 304);
    }
    const film = make(1280, 788),
      ctx = film.getContext('2d');
    window.partsFilm = (frame) => {
      const time = frame * 40;
      const section = Math.min(2, Math.floor(time / duration)),
        zone = actions[section];
      const local = time - section * duration,
        pose = poseAt(rig, zone, local);
      backdrop(ctx, 1280, 788);
      label(ctx, '杏栗 · ' + actionNames[zone], 24, 41, 30, true);
      ctx.textAlign = 'right';
      label(ctx, pose.phase + '   ' + (local / 1000).toFixed(2) + ' / 2.80 秒', 1254, 40, 20, false);
      ctx.textAlign = 'left';
      label(ctx, '合成', 24, 76, 19, true);
      label(ctx, '同帧骨骼与触点', 652, 76, 19, true);
      const camera = draw(pose, 'all');
      ctx.drawImage(skin, 24, 88, 602, 465);
      ctx.drawImage(skin, 652, 88, 602, 465);
      drawGuides(guides, rig, pose, camera, 'all', { bones: true, pointer: true });
      ctx.drawImage(guides, 652, 88, 602, 465);
      for (const [i, name] of groups.entries()) {
        const x = 24 + i * 249;
        label(ctx, partNames[name], x, 593, 20, true);
        cutout(ctx, name, pose, x, 605, 235, 159);
      }
      return film.toDataURL('image/jpeg', 0.95).split(',')[1];
    };
    function readImage(img) {
      read.clearRect(0, 0, w, h);
      read.drawImage(img, 0, 0);
      return read.getImageData(0, 0, w, h).data;
    }
    function difference(a, b, y0 = 0) {
      let max = 0,
        total = 0,
        changed = 0;
      const start = y0 * w * 4;
      for (let i = start; i < a.length; i += 4) {
        let at = 0;
        for (let k = 0; k < 3; k++) {
          const n = Math.abs(a[i + k] - b[i + k]);
          at = Math.max(at, n);
          total += n;
        }
        max = Math.max(max, at);
        if (at) changed++;
      }
      return { max, changed, mean: +(total / ((a.length - start) * 0.75)).toFixed(6) };
    }
    draw(neutral);
    const baseline = readImage(skin);
    const reference = difference(baseline, readImage(original));
    const samples = {};
    for (const zone of actions) {
      const peakPose = poseAt(rig, zone, 1080);
      draw(peakPose);
      const peak = readImage(skin);
      // Keep the geometry and eye pose fixed. Changing only the stored contact
      // depth must leave the painted pixels identical.
      for (const bone of peakPose.bones) bone.depth = 0;
      draw(peakPose);
      const depthOnlyRGB = difference(peak, readImage(skin));
      const views = {};
      for (const group of groups) {
        draw(neutral, group);
        const a = readImage(skin);
        draw(poseAt(rig, zone, 1080), group);
        views[group] = difference(a, readImage(skin)).changed;
      }
      draw(poseAt(rig, zone, duration));
      samples[zone] = {
        peakRGB: difference(baseline, peak),
        depthOnlyRGB,
        atAndBelowSill: difference(baseline, peak, rig.railY),
        endRGB: difference(baseline, readImage(skin)),
        soloViewChangedPixels: views,
      };
    }
    return { board: board.toDataURL('image/jpeg', 0.95).split(',')[1], reference, samples };
  });
  for (const sample of Object.values(observations.samples)) {
    assert(sample.peakRGB.changed > 1000);
    assert.equal(sample.depthOnlyRGB.changed, 0, 'contact depth changed the painted colours');
    assert.equal(sample.endRGB.max, 0);
    assert.equal(sample.atAndBelowSill.max, 0);
    assert(Object.values(sample.soloViewChangedPixels).every((n) => n > 0));
  }
  assert(observations.reference.max <= 2, JSON.stringify(observations.reference));
  const filmPath = join(scratch, 'gestures.mp4');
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
      '19',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      filmPath,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const finished = once(encoder, 'close');
  for (let i = 0; i < 210; i++) {
    const jpeg = await page.evaluate((i) => window.partsFilm(i), i);
    if (!encoder.stdin.write(Buffer.from(jpeg, 'base64'))) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  const [code] = await finished;
  encoder = null;
  assert.equal(code, 0);
  assert.deepEqual(errors, []);
  await copyFile(filmPath, target('gestures.mp4'));
  await writeFile(target('parts-board.jpg'), Buffer.from(observations.board, 'base64'));
  const report = {
    browser: browser.version(),
    fps: 25,
    durationMs: 8400,
    frames: 210,
    reference: observations.reference,
    actions: observations.samples,
  };
  await writeFile(target('browser-results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
} finally {
  if (encoder) encoder.kill();
  await browser.close();
  await rm(scratch, { recursive: true, force: true });
}
