import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  return errors;
}

/** Count distinct colours in a PNG by decoding it in the page with a 2D canvas. */
async function distinctColours(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < data.length; i += 16) {
      seen.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
      if (seen.size > 64) break;
    }
    return seen.size;
  }, png.toString('base64'));
}

test('?room=1 renders the 3D room', async ({ page }) => {
  // Software WebGL under a parallel run took 26 to 31 s here; the 30 s default made this flaky.
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.goto('/?room=1');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'room');
  const canvas = page.locator('canvas#scene');
  await expect(canvas).toBeVisible();
  // Let a few frames render.
  await page.waitForTimeout(1000);
  const png = await canvas.screenshot();
  expect(await distinctColours(page, png)).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

test('?room=0 renders the static page', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?room=0');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'static');
  await expect(page.locator('main#static h1')).toContainText('Venkatarao Gali');
  await expect(page.locator('main#static')).toBeVisible();
  expect(errors).toEqual([]);
});
