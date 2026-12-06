import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { faceLayout } from './face.mjs';
import { groupCamera } from './renderer.mjs';
import { poseAt } from './motion.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.LUIS_PLAYWRIGHT_MODULE || 'playwright');
const rig = JSON.parse(await readFile(new URL('assets/rig.json', import.meta.url)));
const axis = faceLayout(rig).x;
const url =
  process.env.LUIS_PARTS_URL ||
  'http://127.0.0.1:8774/development-paths/window-animation/skeletal-player/parts/index.html';
const browser = await chromium.launch({
  executablePath: process.env.LUIS_CHROME_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
const report = [];
let preview;
try {
  for (const width of [1200, 365]) {
    const page = await browser.newPage({ viewport: { width, height: 880 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    const stage = page.locator('.stage[data-ready=true]');
    await stage.waitFor();
    await page.locator('#idle').uncheck();
    if (width === 1200) {
      await page.getByLabel('显示判定区').check();
      assert(await page.locator('#zone-key').isVisible());
      if (process.argv.includes('--write')) preview = await stage.screenshot();
      await page.getByLabel('显示判定区').uncheck();
      assert(!(await page.locator('#zone-key').isVisible()));
    }
    await page.clock.install({ time: new Date('2026-11-30T12:00:00Z') });
    await page.clock.pauseAt(new Date('2026-11-30T12:00:02Z'));
    let view = 'all',
      presses = 0;
    async function move(x, y) {
      await stage.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const box = await stage.boundingBox();
      const [l, t, w, h] = groupCamera(rig, view);
      await page.mouse.move(box.x + ((x - l) * box.width) / w, box.y + ((y - t) * box.height) / h);
    }
    async function press(x, y, expected) {
      await move(x, y);
      const label = [width, view, x, y, expected].join(' ');
      assert.equal((await stage.getAttribute('data-hit')) || '', expected, 'hover ' + label);
      await page.mouse.down();
      await page.clock.runFor(160);
      assert.equal(await stage.getAttribute('data-action'), expected, 'press ' + label);
      assert.equal(await stage.getAttribute('data-phase'), expected ? '按住' : '静息', label);
      presses++;
    }
    async function release() {
      await page.mouse.up();
      await page.clock.runFor(230);
      assert.equal(await stage.getAttribute('data-phase'), '静息');
    }
    // Mirror actual presses across the fitted eye midpoint, through the normal hover and capture handlers.
    for (const [x, y, expected] of [
      [283, 156, 'head'],
      [250, 302, 'head'],
      [245, 360, ''],
      [220, 418, ''],
      [337, 462, 'left'],
      [345, 527, 'left'],
      [130, 510, 'left'],
      [178, 600, 'left'],
      [140, 66, ''],
      [90, 645, ''],
      [116, 600, ''],
      [305, 666, ''],
      [403, 530, ''],
    ]) {
      await press(x, y, expected);
      await release();
      await press(2 * axis - x, y, expected === 'left' ? 'right' : expected);
      await release();
    }
    for (const [y, expected] of [
      [531, ''],
      [578, ''],
      [650, 'chin'],
      [686, ''],
      [711, ''],
    ]) {
      await press(axis, y, expected);
      await release();
    }
    await press(178, 600, 'left');
    for (const [x, y, action] of [
      [axis, 650, 'chin'],
      [2 * axis - 178, 600, 'right'],
    ]) {
      await move(x, y);
      await page.clock.runFor(200);
      assert.equal(await stage.getAttribute('data-action'), action);
    }
    await release();
    await press(283, 156, 'head');
    await move(178, 600);
    await page.clock.runFor(160);
    assert.equal(await stage.getAttribute('data-action'), 'head');
    await release();
    await press(245, 360, '');
    await move(283, 156);
    await page.clock.runFor(160);
    assert.equal(await stage.getAttribute('data-phase'), '静息');
    await release();

    // Cropped material views use a different camera but the same start bounds.
    for (const [part, x, y, expected] of [
      ['hair', 283, 156, 'head'],
      ['hair', 178, 600, ''],
      ['face', 345, 527, 'left'],
      ['face', axis, 650, 'chin'],
      ['eyes', 337, 462, ''],
    ]) {
      view = part;
      await page.locator('button[data-view=' + view + ']').click({ force: true });
      await press(x, y, expected);
      await release();
    }
    view = 'all';
    await page.locator('button[data-view=all]').click({ force: true });
    await page.locator('#time').evaluate((el) => {
      el.value = '1080';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const [a, b, c, d, tx, ty] = poseAt(rig, 'head', 1080).byId.get('face').skin;
    await press(a * 178 + c * 570 + tx, b * 178 + d * 570 + ty, 'left');
    assert.equal(await stage.getAttribute('data-mode'), 'direct');
    await release();
    assert.deepEqual(errors, []);
    report.push({ viewportWidth: width, presses });
    await page.close();
  }
  if (preview) await writeFile(new URL('touch-zones.png', import.meta.url), preview);
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
