import { describe, expect, it } from 'vitest';
import { profile, publicLinks } from '../../src/content/profile';
import { renderStaticHtml } from '../../src/static/render';

const serialised = JSON.stringify(profile);

/** Every string value in the profile, with its JSON path. */
function strings(value: unknown, path = 'profile'): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => strings(v, `${path}.${k}`));
  }
  return [];
}
const allStrings = strings(profile);

describe('environment counts', () => {
  it('states no fixed environment counts or the old provisioning time', () => {
    for (const banned of ['4000', '4,000', '~300', 'about 300', '3 hours', '3 h']) {
      expect(serialised, banned).not.toContain(banned);
    }
  });

  it('uses the agreed wording for fleet size, DR coverage and provisioning', () => {
    const pega = profile.eras.find((e) => e.id === 'pega')!;
    expect(pega.metrics).toContainEqual({ value: 'Thousands', label: 'environments managed by the control plane' });
    expect(pega.metrics).toContainEqual({ value: '5 days to hours', label: 'to provision a complete client' });
    expect(profile.flagships.dr.metrics).toContainEqual({ value: 'Hundreds', label: 'DR-enabled environments' });
    expect(profile.flagships.dr.metrics).toContainEqual({ value: 'Thousands', label: 'environments in the fleet' });
    expect(serialised).toContain('Provisioning a complete client went from 5 days to a few hours.');
    expect(serialised).toContain('hundreds of environments are DR-enabled');
    expect(serialised).not.toMatch(/of roughly/);
  });
});

describe('eras', () => {
  it('has exactly 5 eras with the agreed ids, in order', () => {
    expect(profile.eras.map((e) => e.id)).toEqual(['pega', 'sia', 'tcs-fullstack', 'tcs-solution', 'solivar']);
  });

  it('every era has the required fields and a hex accent', () => {
    for (const era of profile.eras) {
      expect(era.company).toBeTruthy();
      expect(era.role).toBeTruthy();
      expect(era.period).toBeTruthy();
      expect(era.summary).toBeTruthy();
      expect(era.highlights.length).toBeGreaterThan(0);
      expect(era.metrics.length).toBeGreaterThan(0);
      expect(era.projects.length).toBeGreaterThan(0);
      expect(era.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('content rules', () => {
  it('contains no phone number anywhere', () => {
    // Phone-shaped numbers: 10+ digits in groups of 3-5 with single separators, optional country code.
    // (Date ranges like "2019-10 - 2020-03" do not match: their groups are too short.)
    const phone = /(?:\+\d{1,3}[\s-]?)?\b\d{3,5}[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/;
    expect('+91 9876543210').toMatch(phone);
    expect('987-654-3210').toMatch(phone);
    expect(serialised).not.toMatch(phone);
    expect(serialised.toLowerCase()).not.toMatch(/phone|tel:/);
  });

  it('lists five certifications in profile order with name and issuer only', () => {
    expect(profile.certifications.map((c) => c.id)).toEqual(['togaf9', 'cka', 'aws-sap', 'aws-saa', 'aws-scs']);
    for (const c of profile.certifications) expect(Object.keys(c).sort()).toEqual(['badge', 'id', 'issuer', 'name']);
  });

  it('mentions AWS certifications only in the certifications list, with no status or year wording', () => {
    for (const [path, s] of allStrings) {
      if (/aws certified|aws certification/i.test(s)) {
        expect(path, path).toContain('certifications');
        expect(s, path).not.toMatch(/lapsed|active|current|valid|expired|\b(19|20)\d\d\b/i);
      }
    }
  });

  it('never says the Troubleshooting Agent was built', () => {
    const agentText = [
      ...strings(profile.flagships.agent, 'flagships.agent'),
      ...allStrings.filter(([, s]) => /troubleshooting agent/i.test(s)),
      ...strings(profile.eras.flatMap((e) => e.projects).filter((p) => /agent/i.test(p.name)), 'projects'),
    ];
    expect(agentText.length).toBeGreaterThan(0);
    for (const [path, s] of agentText) expect(s, path).not.toMatch(/\bbuil(t|d|ds|ding)\b/i);
    expect(JSON.stringify(profile.flagships.agent)).toMatch(/designed/i);
    expect(JSON.stringify(profile.flagships.agent)).toContain('92%');
    expect(JSON.stringify(profile.flagships.agent)).toContain('99%');
  });

  it('only mentions Azure as Azure OpenAI', () => {
    for (const [path, s] of allStrings) {
      for (const m of s.matchAll(/azure(\s+\w+)?/gi)) expect(m[0], path).toMatch(/^azure openai$/i);
    }
  });

  it('makes no headcount claims', () => {
    expect(serialised).not.toMatch(/team of \d+|\d+\s*(direct reports|engineers|people|staff)\b|(managed|led|leading) (a team of )?\d+/i);
  });

  it('contains no em dashes (or en dashes)', () => {
    expect(serialised).not.toMatch(/[—–]/);
  });

  it('skips [TODO] items from the source', () => {
    expect(serialised).not.toMatch(/todo/i);
  });

  it('contains no email address or mailto: link anywhere (the profile ships in the bundle)', () => {
    const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
    expect('someone@example.com').toMatch(email);
    expect(serialised).not.toMatch(email);
    expect(serialised.toLowerCase()).not.toContain('mailto:');
    expect(serialised.toLowerCase()).not.toContain('outlook');
  });

  it('keeps LinkedIn, X and website public', () => {
    const byKind = Object.fromEntries(profile.links.map((l) => [l.kind, l]));
    expect(byKind.linkedin?.public).toBe(true);
    expect(byKind.x?.public).toBe(true);
    expect(byKind.website?.public).toBe(true);
    expect(publicLinks.every((l) => l.public)).toBe(true);
  });

  it('has both flagships', () => {
    expect(profile.flagships.dr.id).toBe('dr');
    expect(profile.flagships.agent.id).toBe('agent');
  });
});

describe('renderStaticHtml', () => {
  const html = renderStaticHtml(profile);

  it('renders the name in an h1', () => {
    expect(html).toMatch(/<h1[^>]*>Venkatarao Gali<\/h1>/);
  });

  it('renders only public links', () => {
    const p = structuredClone(profile);
    p.links.push({ kind: 'website', label: 'Hidden', href: 'https://hidden.example/', public: false });
    const out = renderStaticHtml(p);
    for (const l of p.links) {
      if (l.public) expect(out).toContain(l.href);
      else expect(out).not.toContain(l.href);
    }
    expect(out).not.toContain('mailto:');
  });

  it('renders each certification once, with no status wording', () => {
    for (const c of profile.certifications) {
      // Each name appears exactly once, as visible (not aria-hidden) text.
      expect(html.split(`>${c.name}<`).length - 1, c.name).toBe(1);
      const start = html.lastIndexOf('<li', html.indexOf(`>${c.name}<`));
      const block = html.slice(start, html.indexOf('</li>', start));
      expect(block).not.toContain('aria-hidden');
      expect(block).toContain(c.issuer);
      expect(block).toMatch(/<li class="st-cert( has-badge)?">/);
      expect(block).not.toMatch(/lapsed|active/i);
    }
  });

  it('contains no phone number or em dash', () => {
    expect(html).not.toMatch(/\b\d{10}\b/);
    expect(html.toLowerCase()).not.toContain('tel:');
    expect(html).not.toMatch(/[—–]/);
  });
});

describe('disaster recovery wording', () => {
  it('never describes DR as spanning AWS and GCP', () => {
    for (const [path, s] of strings(profile)) {
      expect(s.toLowerCase(), path).not.toContain('multi-cloud disaster recovery');
      expect(s.toLowerCase(), path).not.toContain('between aws and gcp');
    }
  });
});
