import { describe, expect, it } from 'vitest';
import { profile } from '../../src/content/profile';
import type { Profile } from '../../src/content/types';
import { pageDescription, personJsonLd, renderHead } from '../../src/static/head';
import { injectStatic } from '../../src/static/prerender-plugin';
import { escapeHtml as esc, renderStaticHtml } from '../../src/static/render';

const html = renderStaticHtml(profile);
const clone = (): Profile => structuredClone(profile);

/** The <li class="st-cert ..."> block that contains the given cert name. */
function certBlock(out: string, name: string): string {
  const blocks = out.split('<li class="st-cert');
  const hit = blocks.find((b) => b.includes(`st-cert-name">${name}<`));
  if (!hit) throw new Error(`cert not rendered: ${name}`);
  return hit.split('</li>')[0]!;
}

describe('renderStaticHtml (T4)', () => {
  it('escapes all profile text', () => {
    const p = clone();
    p.name = '<script>alert(1)</script>';
    p.about = '"><img src=x onerror=alert(1)>';
    p.eras[0]!.company = '<script>x</script> & Co';
    p.eras[0]!.accent = 'red;}</style><script>';
    p.certifications[0]!.name = '<b>cert</b>';
    p.links = [{ kind: 'website', label: '<i>site</i>', href: 'https://example.com/"onmouseover="x', public: true }];
    const out = renderStaticHtml(p);
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img src=x');
    expect(out).not.toContain('<b>cert');
    expect(out).not.toContain('<i>site');
    expect(out).not.toContain('"onmouseover');
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).toContain('&amp; Co');
  });

  it('has exactly one h1 with the name', () => {
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toMatch(/<h1>Venkatarao Gali<\/h1>/);
  });

  it('renders all five eras with role, company, period and metrics', () => {
    expect(profile.eras).toHaveLength(5);
    for (const era of profile.eras) {
      expect(html).toContain(`id="era-${era.id}"`);
      expect(html).toContain(era.company);
      expect(html).toContain(era.role);
      expect(html).toContain(era.period);
      for (const m of era.metrics) expect(html).toContain(esc(m.value));
      for (const pr of era.projects) expect(html).toContain(esc(pr.name));
    }
  });

  it('renders both flagships with their metrics', () => {
    for (const f of Object.values(profile.flagships)) {
      expect(html).toContain(`id="${f.id}"`);
      expect(html).toContain(f.title);
      for (const m of f.metrics) expect(html).toContain(esc(m.value));
    }
  });

  it('uses the 3D deep-link section ids', () => {
    for (const id of ['about', 'work', 'dr', 'agent', 'certs', 'skills', 'contact']) {
      expect(html).toContain(`id="${id}"`);
    }
  });

  it('nav anchors all point at ids that exist', () => {
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)![0];
    const targets = [...nav.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(5);
    for (const t of targets) expect(html).toContain(`id="${t}"`);
  });

  it('renders only public links', () => {
    for (const l of profile.links) {
      if (l.public) expect(html).toContain(l.href);
      else expect(html).not.toContain(l.href);
    }
    expect(html).not.toContain('mailto:');
    expect(html.toLowerCase()).not.toContain('outlook.com');
    const p = clone();
    p.links.push({ kind: 'website', label: 'Secret', href: 'https://secret.example', public: false });
    expect(renderStaticHtml(p)).not.toContain('secret.example');
  });

  it('lists all certifications in one list, in profile order, with no status labels or groups', () => {
    for (const c of profile.certifications) expect(certBlock(html, c.name)).not.toMatch(/lapsed|active|st-badge/i);
    const section = html.slice(html.indexOf('id="certs"'), html.indexOf('</section>', html.indexOf('id="certs"')));
    expect(section.split('<ul class="st-certs"').length - 1).toBe(1);
    expect(section).not.toContain('<h3');
    const pos = profile.certifications.map((c) => section.indexOf(c.name));
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it('JSON-LD lists every certification by name and issuer, without validity dates', () => {
    const ld = personJsonLd(profile) as { hasCredential: Record<string, unknown>[] };
    expect(ld.hasCredential).toHaveLength(profile.certifications.length);
    profile.certifications.forEach((c, i) => {
      expect(ld.hasCredential[i]).toEqual({ '@type': 'EducationalOccupationalCredential', name: c.name, recognizedBy: { '@type': 'Organization', name: c.issuer } });
    });
    expect(JSON.stringify(ld.hasCredential)).not.toMatch(/valid|expires|lapsed|active/i);
  });

  it('links to the 3D room', () => {
    expect(html).toMatch(/<a class="st-enter"[^>]*href="\?room=1"/);
    expect(html).toContain('Enter the 3D room');
  });

  it('contains no em or en dash and no phone number', () => {
    expect(html).not.toMatch(/[—–]/);
    expect(html).not.toMatch(/tel:/i);
    expect(html).not.toMatch(/\+91|\b\d{10}\b|\d{3}[\s.-]\d{3}[\s.-]\d{4}/);
  });
});

describe('head metadata (T4)', () => {
  const head = renderHead(profile);

  it('JSON-LD parses, is a Person, and has no telephone or email', () => {
    const m = head.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(m).not.toBeNull();
    const ld = JSON.parse(m![1]!);
    expect(ld['@type']).toBe('Person');
    expect(ld.name).toBe(profile.name);
    expect(ld.telephone).toBeUndefined();
    expect(ld.email).toBeUndefined();
    const raw = JSON.stringify(ld).toLowerCase();
    expect(raw).not.toContain('mailto');
    expect(raw).not.toContain('outlook.com');
    expect(ld.sameAs).toEqual(profile.links.filter((l) => l.public).map((l) => l.href));
  });

  it('JSON-LD cannot break out of its script element', () => {
    const p = clone();
    p.tagline = '</script><script>alert(1)</script>';
    const h = renderHead(p);
    expect(h.match(/<\/script>/g)).toHaveLength(1);
    expect(personJsonLd(p).description).toBe(p.tagline);
    expect(personJsonLd(p).jobTitle).toBe(p.headline);
  });

  it('has title, description, canonical, Open Graph and Twitter tags', () => {
    expect(head).toContain(`<title>${profile.name}, ${profile.headline}</title>`);
    expect(head).toMatch(/<meta name="description" content="[^"]+"/);
    expect(pageDescription(profile).startsWith(profile.tagline)).toBe(true);
    expect(pageDescription(profile).length).toBeLessThanOrEqual(165);
    expect(head).toMatch(/<link rel="canonical"/);
    expect(head).toMatch(/<meta property="og:title"/);
    expect(head).toMatch(/<meta name="twitter:card" content="summary"/);
    expect(head).toMatch(/<meta name="theme-color"/);
    expect(head).not.toMatch(/[—–]/);
  });

  it('prerender injects head and body, and fails loudly without markers', () => {
    const tpl = '<html><head><!-- static:head --></head><body><main id="static"></main></body></html>';
    const out = injectStatic(tpl);
    expect(out).toContain('<title>');
    expect(out).toMatch(/<main id="static">[\s\S]*<h1>Venkatarao Gali<\/h1>[\s\S]*<\/main>/);
    expect(() => injectStatic('<main id="static"></main>')).toThrow(/static:head/);
    expect(() => injectStatic('<!-- static:head -->')).toThrow(/main/);
  });
});
