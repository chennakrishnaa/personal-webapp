import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  return errors;
}

const card = (page: Page) => page.getByRole('dialog');

test('nav Work opens the Pega card, Escape closes it', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?room=1');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'room');
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toContainText('Pega Systems');
  await expect(page).toHaveURL(/#era-pega$/);
  // Step to the next era.
  await page.getByRole('button', { name: /^Next era/ }).click();
  await expect(card(page)).toContainText('Singapore Airlines');
  await expect(page).toHaveURL(/#era-sia$/);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  await expect(page).not.toHaveURL(/#/);
  expect(errors).toEqual([]);
});

test('deep link #era-pega opens the Pega card on load', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?room=1#era-pega');
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toContainText('Pega Systems');
  await page.getByRole('button', { name: /Close card/ }).click();
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test('certifications list all five with no status wording, contact shows only public links', async ({ page }) => {
  await page.goto('/?room=1#certs');
  await expect(card(page).locator('.cp-cert')).toHaveCount(5);
  await expect(card(page)).toContainText('AWS Certified Security - Specialty');
  await expect(card(page)).not.toContainText(/lapsed|active/i);
  await page.getByRole('button', { name: 'Contact', exact: true }).click();
  await expect(card(page)).toContainText('LinkedIn');
  await expect(card(page).locator('a[href^="mailto:"]')).toHaveCount(0);
});

test('keyboard only: Tab to a nav button, Enter opens a card with focus inside', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?room=1');
  const about = page.getByRole('button', { name: 'About', exact: true });
  await expect(about).toBeVisible();
  let reached = false;
  for (let i = 0; i < 15 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await about.evaluate((el) => el === document.activeElement);
  }
  expect(reached).toBe(true);
  await page.keyboard.press('Enter');
  await expect(card(page)).toBeVisible();
  expect(await card(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeHidden();
  // Focus returns to the nav button that opened it.
  expect(await about.evaluate((el) => el === document.activeElement)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('card entry animation never fades', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`card is fully opaque from the first frame at ${viewport.width} px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/?room=1');
      await page.getByRole('button', { name: 'About', exact: true }).click();
      await expect(card(page)).toBeVisible();
      // Bright 3D text must never show through the card while it animates in.
      const opacities = await card(page).evaluate(async (el) => {
        const out: string[] = [];
        for (let i = 0; i < 5; i++) {
          out.push(getComputedStyle(el).opacity);
          await new Promise((r) => setTimeout(r, 50));
        }
        return out;
      });
      expect(opacities.every((o) => o === '1')).toBe(true);
    });
  }
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('nothing overflows horizontally at 390 px, with and without a card', async ({ page }) => {
    const errors = collectErrors(page);
    const overflow = () =>
      page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const bad = [...document.querySelectorAll<HTMLElement>('#ui *')].filter((el) => {
          if (el.closest('.cp-nav ul') && !el.matches('.cp-nav ul')) return false; // nav row scrolls internally
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > vw + 0.5 || r.left < -0.5);
        });
        return { scroll: document.documentElement.scrollWidth - vw, bad: bad.map((b) => b.className) };
      });
    await page.goto('/?room=1');
    await page.waitForTimeout(300);
    expect(await overflow()).toEqual({ scroll: 0, bad: [] });
    await page.getByRole('button', { name: 'Work', exact: true }).click();
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(600);
    expect(await overflow()).toEqual({ scroll: 0, bad: [] });
    expect(errors).toEqual([]);
  });

  test('the bottom sheet background is fully opaque', async ({ page }) => {
    await page.goto('/?room=1#era-sia');
    await expect(card(page)).toBeVisible({ timeout: 30_000 });
    // rgb() rather than rgba(): no 3D text may show through the sheet.
    const bg = await card(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toMatch(/^rgb\(/);
  });
});

// ---------- behaviour coverage (T7) ----------

const DEEP_LINKS: { hash: string; title: string; kicker?: RegExp; subtitle?: RegExp }[] = [
  { hash: '#about', title: 'Venkatarao Gali', kicker: /^About$/ },
  { hash: '#era-sia', title: 'Singapore Airlines', kicker: /^Work 2 of 5/ },
  { hash: '#era-tcs-fullstack', title: 'Tata Consultancy Services', kicker: /^Work 3 of 5/, subtitle: /Full Stack Architect/ },
  { hash: '#era-tcs-solution', title: 'Tata Consultancy Services', kicker: /^Work 4 of 5/ },
  { hash: '#era-solivar', title: 'Solivar Software', kicker: /^Work 5 of 5/ },
  { hash: '#dr', title: 'Cross-region disaster recovery' },
  { hash: '#agent', title: 'Troubleshooting Agent' },
  { hash: '#certs', title: 'Certifications' },
  { hash: '#skills', title: 'Skills and domains' },
  { hash: '#contact', title: 'Get in touch' },
];

const roomReady = (page: Page) =>
  expect(page.getByRole('button', { name: 'About', exact: true })).toBeVisible({ timeout: 30_000 });

test('every deep link opens the right card via hashchange; close clears the hash', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.goto('/?room=1');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'room');
  await roomReady(page);
  for (const link of DEEP_LINKS) {
    await page.evaluate((h) => (location.hash = h), link.hash);
    await expect(card(page).locator('.cp-title'), link.hash).toHaveText(link.title);
    if (link.kicker) await expect(card(page).locator('.cp-kicker'), link.hash).toHaveText(link.kicker);
    if (link.subtitle) await expect(card(page).locator('.cp-subtitle'), link.hash).toHaveText(link.subtitle);
    await expect(page).toHaveURL(new RegExp(`${link.hash}$`));
  }
  // Education and languages (About) and domains (Skills) are reachable in room mode.
  await page.evaluate(() => (location.hash = '#about'));
  await expect(card(page)).toContainText('Education');
  await expect(card(page)).toContainText('Languages');
  await page.evaluate(() => (location.hash = '#skills'));
  await expect(card(page)).toContainText('Domains');
  // The close button closes the card and clears the hash.
  await page.getByRole('button', { name: /Close card/ }).click();
  await expect(card(page)).toBeHidden();
  await expect(page).not.toHaveURL(/#/);
  expect(errors).toEqual([]);
});

test('rapid switching across five nav buttons leaves exactly one card showing the last', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/?room=1');
  await roomReady(page);
  const labels = ['About', 'Disaster recovery', 'Agent', 'Skills', 'Certifications'];
  const elapsed = await page.evaluate((ls) => {
    const t0 = performance.now();
    for (const l of ls) document.querySelector<HTMLButtonElement>(`.cp-nav-btn[data-nav="${l}"]`)!.click();
    return performance.now() - t0;
  }, labels);
  expect(elapsed).toBeLessThan(1000);
  await expect(page.locator('[role="dialog"]:not([hidden])')).toHaveCount(1);
  await expect(page.locator('.cp-card')).toHaveCount(1);
  await expect(card(page).locator('.cp-title')).toHaveText('Certifications');
  await expect(page).toHaveURL(/#certs$/);
  await expect(page.locator('.cp-nav-btn[aria-current="true"]')).toHaveText('Certifications');
});

test.describe('canvas picking', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('clicking the monitor at home opens the About card', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/?room=1');
    await roomReady(page);
    // Fixed point on the monitor screen, verified against the 1440x900 home screenshot.
    await page.locator('canvas').first().click({ position: { x: 720, y: 420 } });
    await expect(card(page).locator('.cp-title')).toHaveText('Venkatarao Gali', { timeout: 30_000 });
    await expect(page).toHaveURL(/#about$/);
  });
});

test('contact links open in a new tab with noopener', async ({ page }) => {
  await page.goto('/?room=1#contact');
  const links = card(page).locator('a');
  await expect(links.first()).toBeVisible({ timeout: 30_000 });
  const attrs = await links.evaluateAll((as) =>
    as.map((a) => ({ tag: a.tagName, target: a.getAttribute('target'), rel: a.getAttribute('rel') ?? '' })),
  );
  expect(attrs.length).toBeGreaterThan(0);
  for (const a of attrs) {
    expect(a.tag).toBe('A');
    expect(a.target).toBe('_blank');
    expect(a.rel.split(/\s+/)).toContain('noopener');
  }
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('cards open and run no CSS animation', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = collectErrors(page);
    await page.goto('/?room=1');
    await page.getByRole('button', { name: 'Skills', exact: true }).click({ timeout: 30_000 });
    await expect(card(page).locator('.cp-title')).toHaveText('Skills and domains');
    const running = await card(page).evaluate(
      (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
    );
    expect(running).toBe(0);
    expect(errors).toEqual([]);
  });
});

test('a full room session talks only to the test server, with no errors or failed requests', async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  const failed: string[] = [];
  const errors = collectErrors(page);
  page.on('request', (r) => {
    const u = r.url();
    if (u.startsWith('data:') || u.startsWith('blob:')) return;
    if (new URL(u).origin !== origin) foreign.push(u);
  });
  page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => {
    if (r.status() >= 400) failed.push(`${r.url()} ${r.status()}`);
  });
  await page.goto('/?room=1');
  await page.getByRole('button', { name: 'About', exact: true }).click({ timeout: 30_000 });
  await expect(card(page).locator('.cp-title')).toHaveText('Venkatarao Gali');
  await page.getByRole('button', { name: 'Contact', exact: true }).click();
  await expect(card(page).locator('.cp-title')).toHaveText('Get in touch');
  await page.getByRole('button', { name: /Close card/ }).click();
  await expect(card(page)).toBeHidden();
  await page.waitForTimeout(1000);
  expect(foreign).toEqual([]);
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});
