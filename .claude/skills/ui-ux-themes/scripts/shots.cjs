/**
 * Screenshots of the main screens at the sizes we care about, plus two simple layout checks.
 *   node .claude/skills/ui-ux-themes/scripts/shots.cjs http://localhost:5173 <output folder> [lesson step] [day|night]
 * Needs Playwright with Chromium (pre-installed in Claude Code cloud sessions). Use the dev server: a build with
 * accounts turned on stops at the sign-in screen.
 */
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');

const [url, out, stepArg = '1', theme = 'day'] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: shots.cjs <url> <output folder> [lesson step] [day|night]');
  process.exit(1);
}
const step = Math.max(1, Number.parseInt(stepArg, 10) || 1);
mkdirSync(out, { recursive: true });

const SIZES = { small: [360, 640], iphone: [390, 844], ipad: [820, 1180] };

/** What is wrong with the screen, measured in the page. */
const measure = () => {
  const problems = [];
  const w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > w) problems.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${w})`);
  const top = document.querySelector('[role="dialog"]') ?? document; // not the buttons behind an open dialog
  for (const b of top.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (!r.width) continue;
    const name = b.getAttribute('aria-label') || b.textContent.trim().slice(0, 30);
    if (r.width < 43.5 || r.height < 43.5) problems.push(`small button ${Math.round(r.width)}x${Math.round(r.height)}: ${name}`);
    if (r.left < -1 || r.right > w + 1) problems.push(`button cut off at the side: ${name}`);
  }
  return problems;
};

async function run(browser, name, [width, height]) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  const lines = [];
  const shot = async (screen) => {
    await page.waitForTimeout(900); // let the entry animations end
    await page.screenshot({ path: join(out, `${name}-${screen}.png`) });
    for (const p of await page.evaluate(measure)) lines.push(`${name}/${screen}: ${p}`);
  };
  try {
    await page.goto(url);
    const setSaved = (change) => page.evaluate(async (c) => {
      const { loadProgress, saveProgress } = await import('/src/lib/progress.ts');
      await saveProgress({ ...(await loadProgress()), ...c });
    }, change);
    const start = page.getByRole('button', { name: 'Bắt đầu chơi' });
    await start.waitFor();
    if (theme === 'night') {
      await setSaved({ theme });
      await page.reload();
      await start.waitFor();
    }
    await shot('1-welcome');
    await start.click();
    await page.getByRole('button', { name: 'Học bài tiếp theo' }).waitFor();
    await shot('2-map');

    // the parent area opens after holding the gear; opening a world there unlocks every lesson
    await page.locator('.gear').hover();
    await page.mouse.down();
    await page.getByRole('dialog').waitFor();
    await page.mouse.up();
    await shot('4-parent');
    await page.getByRole('button', { name: 'Xong', exact: true }).click();

    // open the lesson at the wanted step the way a returning child does: from the saved place
    if (step > 1) {
      const first = await page.evaluate(async () => {
        const { id, activities } = (await import('/src/content/worlds.ts')).ALL_LESSONS[0];
        return { id, steps: activities.length };
      });
      await setSaved({ resume: { id: first.id, step: Math.min(step, first.steps) - 1 } });
      await page.reload();
    }
    await page.getByRole('button', { name: 'Học bài tiếp theo' }).click();
    await page.locator('.lesson').waitFor();
    await shot(`3-lesson-step${step}`);
  } finally {
    await context.close();
  }
  return [...lines, ...errors.map((e) => `${name}: ${e}`)];
}

(async () => {
  const browser = await chromium.launch();
  try {
    const results = await Promise.all(Object.entries(SIZES).map(([name, size]) => run(browser, name, size)));
    const problems = results.flat();
    console.log(`Screenshots in ${out}`);
    console.log(problems.length ? problems.join('\n') : 'No overflow, small buttons or page errors found.');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
