import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANCHOR_NAMES, createAnchorObject, type AnchorName } from '../../src/contract';
import { createExhibits } from '../../src/exhibits';
import { profile } from '../../src/content/profile';
import type { Profile } from '../../src/content/types';
import { renderStaticHtml } from '../../src/static/render';
import { cardFor, type CardBlock } from '../../src/ui/content';

const certsSection = (html: string): string => {
  const start = html.indexOf('<section class="st-section" id="certs"');
  return html.slice(start, html.indexOf('</section>', start));
};
const certItems = (p: Profile) => {
  const block = cardFor('certs', p)!.blocks.find((b) => b.type === 'certs') as Extract<CardBlock, { type: 'certs' }>;
  return block.items;
};

describe('certification badges', () => {
  it('every certification has a badge path that exists in public/badges', () => {
    for (const c of profile.certifications) {
      expect(c.badge, c.id).toBe(`/badges/${c.id}.png`);
      const file = resolve(__dirname, '../../public', c.badge!.slice(1));
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size).toBeGreaterThan(1000);
    }
  });

  it('static HTML renders an img with src, alt, size and lazy loading per badge', () => {
    const section = certsSection(renderStaticHtml(profile));
    for (const c of profile.certifications) {
      const re = new RegExp(`<img class="st-cert-badge" src="${c.badge}" alt="([^"]+)" width="96" height="96" loading="lazy"`);
      const m = section.match(re);
      expect(m, c.id).not.toBeNull();
      expect(m![1].replace(/&amp;/g, '&')).toBe(`${c.name} badge`);
    }
    expect(section.split('<img ').length - 1).toBe(profile.certifications.length);
  });

  it('card model carries badge src and alt', () => {
    const items = certItems(profile);
    profile.certifications.forEach((c, i) => {
      expect(items[i].badge).toEqual({ src: c.badge, alt: `${c.name} badge` });
    });
  });

  it('a certification without a badge still renders, without an img', () => {
    const p: Profile = {
      ...profile,
      certifications: [...profile.certifications.slice(0, 1), { id: 'nobadge', name: 'Example Cert', issuer: 'Example Issuer' }],
    };
    const section = certsSection(renderStaticHtml(p));
    expect(section).toContain('<li class="st-cert">\n<span class="st-cert-name">Example Cert</span>');
    expect(section).toContain('Example Issuer');
    expect(section.split('<img ').length - 1).toBe(1);
    const items = certItems(p);
    expect(items[1]).toEqual({ name: 'Example Cert', issuer: 'Example Issuer' });

    // Wall frames build in node (no Image) for both kinds and dispose cleanly.
    const anchors = {} as Record<AnchorName, THREE.Object3D>;
    for (const n of ANCHOR_NAMES) anchors[n] = createAnchorObject(n);
    const ex = createExhibits(anchors, p, { tier: 'low', reducedMotion: true });
    const faces: THREE.Object3D[] = [];
    ex.hotspots.find((h) => h.id === 'certs')!.object.traverse((o) => {
      if (o.name.startsWith('cert-face:')) faces.push(o);
    });
    expect(faces.map((f) => f.userData.badge)).toEqual([profile.certifications[0].badge, undefined]);
    expect(faces[1].userData.lines).toEqual(['Example Issuer', 'Example Cert']);
    ex.dispose();
  });
});
