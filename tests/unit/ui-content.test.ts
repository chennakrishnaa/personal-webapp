import { describe, expect, it } from 'vitest';
import { profile } from '../../src/content/profile';
import { cardFor, cardIds, hashToId, idToHash, navItems } from '../../src/ui/content';

const allText = (v: unknown): string => JSON.stringify(v);

describe('hash routing', () => {
  it('maps ids to hashes and back for every card', () => {
    for (const id of cardIds(profile)) {
      expect(hashToId(idToHash(id), profile)).toBe(id);
    }
  });
  it('uses era- in the hash', () => {
    expect(idToHash('era:pega')).toBe('#era-pega');
    expect(idToHash('era:tcs-fullstack')).toBe('#era-tcs-fullstack');
    expect(idToHash('about')).toBe('#about');
    expect(idToHash(null)).toBe('');
  });
  it('rejects unknown hashes', () => {
    expect(hashToId('', profile)).toBeNull();
    expect(hashToId('#', profile)).toBeNull();
    expect(hashToId('#era-nope', profile)).toBeNull();
    expect(hashToId('#static', profile)).toBeNull();
    expect(hashToId('#ERA-PEGA', profile)).toBe('era:pega');
  });
});

describe('cards', () => {
  it('has a card for every id and none for unknown ids', () => {
    for (const id of cardIds(profile)) expect(cardFor(id, profile)).not.toBeNull();
    expect(cardFor('nope', profile)).toBeNull();
    expect(cardFor('era:nope', profile)).toBeNull();
  });

  it('era cards carry company, role, period, highlights, metrics, projects and wrap prev/next', () => {
    profile.eras.forEach((era, i) => {
      const c = cardFor(`era:${era.id}`, profile)!;
      expect(c.title).toBe(era.company);
      expect(c.subtitle).toContain(era.role);
      expect(c.kicker).toContain(era.period);
      const text = allText(c);
      for (const hl of era.highlights) expect(text).toContain(JSON.stringify(hl).slice(1, -1));
      for (const p of era.projects) expect(text).toContain(JSON.stringify(p.name).slice(1, -1));
      const n = profile.eras.length;
      expect(c.eraNav?.next.id).toBe(`era:${profile.eras[(i + 1) % n]!.id}`);
      expect(c.eraNav?.prev.id).toBe(`era:${profile.eras[(i - 1 + n) % n]!.id}`);
    });
  });

  it('flagship cards use the flagship fields', () => {
    for (const id of ['dr', 'agent'] as const) {
      const f = profile.flagships[id];
      const c = cardFor(id, profile)!;
      expect(c.title).toBe(f.title);
      const text = allText(c);
      expect(text).toContain(f.role);
      for (const p of f.points) expect(text).toContain(JSON.stringify(p).slice(1, -1));
    }
  });

  it('certifications card lists every certification with name and issuer only', () => {
    const c = cardFor('certs', profile)!;
    const block = c.blocks.find((b) => b.type === 'certs');
    if (!block || block.type !== 'certs') throw new Error('no certs block');
    expect(block.items).toHaveLength(profile.certifications.length);
    expect(block.items).toEqual(profile.certifications.map((x) => ({ name: x.name, issuer: x.issuer, badge: { src: x.badge, alt: `${x.name} badge` } })));
  });

  it('contact card shows only public links and never an email', () => {
    const p = structuredClone(profile);
    p.links.push({ kind: 'website', label: 'Hidden', href: 'https://hidden.example/', public: false });
    const c = cardFor('contact', p)!;
    const block = c.blocks.find((b) => b.type === 'links');
    if (!block || block.type !== 'links') throw new Error('no links block');
    expect(block.items.length).toBeGreaterThan(0);
    expect(block.items.every((l) => l.public === true)).toBe(true);
    expect(block.items.length).toBe(p.links.filter((l) => l.public).length);
    expect(allText(c)).not.toContain('hidden.example');
    expect(allText(c)).not.toMatch(/mailto:|@outlook|@gmail/);
  });

  it('no card text contains an em dash or an email address', () => {
    for (const id of cardIds(profile)) {
      const text = allText(cardFor(id, profile));
      expect(text).not.toContain('—');
      expect(text).not.toContain('mailto:');
    }
  });
});

describe('nav', () => {
  it('lists the seven sections, Work matches any era', () => {
    const items = navItems(profile);
    expect(items.map((i) => i.label)).toEqual([
      'About',
      'Work',
      'Disaster recovery',
      'Agent',
      'Certifications',
      'Skills',
      'Contact',
    ]);
    const work = items.find((i) => i.label === 'Work')!;
    expect(work.matches('era:sia')).toBe(true);
    expect(work.matches('about')).toBe(false);
    for (const i of items) expect(cardFor(i.id, profile)).not.toBeNull();
  });
});
