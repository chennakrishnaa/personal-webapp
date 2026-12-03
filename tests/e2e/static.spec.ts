import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  return errors;
}

test.describe('static page', () => {
  test('?room=0 shows the static page with exactly one h1 and no console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?room=0');
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'static');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveText('Venkatarao Gali');
    await expect(page.locator('#work')).toBeVisible();
    // Visitor asked for static explicitly: no auto-route notice.
    await expect(page.locator('#st-notice')).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('nav anchors scroll to existing sections', async ({ page }) => {
    await page.goto('/?room=0');
    const hrefs = await page.locator('nav.st-nav a').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of hrefs) {
      await expect(page.locator(href)).toHaveCount(1);
    }
    await page.locator('nav.st-nav a[href="#contact"]').click();
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('#contact h2')).toBeInViewport();
    await page.locator('nav.st-nav a[href="#certs"]').click();
    await expect(page.locator('#certs h2')).toBeInViewport();
  });

  test('"Enter the 3D room" links to ?room=1', async ({ page }) => {
    await page.goto('/?room=0');
    const link = page.getByRole('link', { name: /Enter the 3D room/ }).first();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', '?room=1');
  });

  test('all five certifications are listed with no status wording', async ({ page }) => {
    await page.goto('/?room=0');
    await expect(page.locator('#certs .st-cert')).toHaveCount(5);
    await expect(page.locator('#certs .st-certs')).toHaveCount(1);
    await expect(page.locator('#certs')).not.toContainText(/lapsed|active/i);
  });

  test('no horizontal overflow at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/?room=0');
    const { sw, cw } = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(sw).toBeLessThanOrEqual(cw);
  });

  test('auto-routed visitors get a dismissible notice', async ({ browser }) => {
    // No WebGL2: main.ts falls back to the static page on its own.
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type === 'webgl2') return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'static');
    await expect(page.locator('html')).toHaveAttribute('data-static-reason', 'no-webgl2');
    const notice = page.locator('#st-notice');
    await expect(notice).toBeVisible();
    await notice.getByRole('button', { name: 'Dismiss notice' }).click();
    await expect(notice).toBeHidden();
    await ctx.close();
  });
});

test.describe('mode is decided before first paint', () => {
  // Block every module script: only the inline <head> script can set the mode.
  const blockModules = (page: import('@playwright/test').Page) =>
    page.route(/\/(assets\/.*\.js|src\/main\.ts)(\?.*)?$/, (r) => r.abort());

  test('?room=1 is room mode without main.ts, so the static page never paints', async ({ page }) => {
    await blockModules(page);
    await page.goto('/?room=1');
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'room');
    await expect(page.locator('html')).not.toHaveAttribute('data-static-reason', /.*/);
    await expect(page.locator('#static')).toBeHidden();
  });

  test('?room=0 sets reason "param" and shows no notice', async ({ page }) => {
    await blockModules(page);
    await page.goto('/?room=0');
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'static');
    await expect(page.locator('html')).toHaveAttribute('data-static-reason', 'param');
    await expect(page.locator('#st-notice')).toBeHidden();
  });

  test('no WebGL2 sets reason "no-webgl2" before main.ts runs', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (type === 'webgl2') return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await blockModules(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'static');
    await expect(page.locator('html')).toHaveAttribute('data-static-reason', 'no-webgl2');
    await expect(page.locator('#st-notice')).toBeVisible();
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('content is visible', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toHaveText('Venkatarao Gali');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#work')).toBeVisible();
    await expect(page.locator('#contact')).toBeVisible();
    await expect(page.getByText('Pega Systems').first()).toBeVisible();
  });
});
