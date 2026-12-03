import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ANCHOR_NAMES, createAnchorObject, type AnchorName } from '../../src/contract';
import { createExhibits } from '../../src/exhibits';
import { profile } from '../../src/content/profile';
import { renderStaticHtml } from '../../src/static/render';
import { cardFor } from '../../src/ui/content';

const NO_STATUS = /lapsed|active/i;
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;

describe('certifications carry no status wording anywhere', () => {
  it('has five certifications', () => {
    expect(profile.certifications).toHaveLength(5);
  });

  it('static HTML certifications section', () => {
    const html = renderStaticHtml(profile);
    const start = html.indexOf('<section class="st-section" id="certs"');
    expect(start).toBeGreaterThan(-1);
    const section = html.slice(start, html.indexOf('</section>', start));
    expect(section).not.toMatch(NO_STATUS);
    for (const c of profile.certifications) expect(count(section, `>${c.name}<`), c.name).toBe(1);
  });

  it('certifications card model', () => {
    const text = JSON.stringify(cardFor('certs', profile));
    expect(text).not.toMatch(NO_STATUS);
    for (const c of profile.certifications) expect(count(text, `"${c.name}"`), c.name).toBe(1);
  });

  it('wall-frame label lines', () => {
    const anchors = {} as Record<AnchorName, THREE.Object3D>;
    for (const n of ANCHOR_NAMES) anchors[n] = createAnchorObject(n);
    const ex = createExhibits(anchors, profile, { tier: 'low', reducedMotion: true });
    const wall = ex.hotspots.find((h) => h.id === 'certs')!.object;
    const lines: string[] = [];
    wall.traverse((o) => {
      if (o.name.startsWith('cert-face:')) lines.push(...(o.userData.lines as string[]));
    });
    expect(lines.join('\n')).not.toMatch(NO_STATUS);
    for (const c of profile.certifications) expect(lines.filter((l) => l === c.name), c.name).toHaveLength(1);
    ex.dispose();
  });
});
