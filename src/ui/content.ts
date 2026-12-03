/**
 * Pure mapping from hotspot id to card content, plus hash routing helpers.
 * No DOM here, so it is unit-testable in node.
 */
import type { Link, Metric, Profile, Project } from '../content/types';

export type CardBlock =
  | { type: 'text'; text: string; lead?: boolean }
  | { type: 'list'; title: string; items: string[] }
  | { type: 'metrics'; items: Metric[] }
  | { type: 'projects'; title: string; items: Project[] }
  | { type: 'certs'; items: { name: string; issuer: string; badge?: { src: string; alt: string } }[] }
  | { type: 'groups'; title: string; groups: { title: string; items: string[] }[] }
  | { type: 'links'; items: Link[] }
  | { type: 'facts'; items: { label: string; value: string }[] };

export interface CardModel {
  id: string;
  /** Small monospace label above the title. */
  kicker: string;
  title: string;
  subtitle?: string;
  /** Optional sentence shown in the header under the subtitle. */
  tagline?: string;
  accent?: string;
  blocks: CardBlock[];
  /** Present for era cards: previous/next era hotspot ids (wrapping). */
  eraNav?: { index: number; count: number; prev: { id: string; label: string }; next: { id: string; label: string } };
}

export interface NavItem {
  label: string;
  id: string;
  /** Returns true if this nav entry represents the given focused id. */
  matches(id: string | null): boolean;
}

export function navItems(profile: Profile): NavItem[] {
  const first = profile.eras[0] ? `era:${profile.eras[0].id}` : 'about';
  const simple = (label: string, id: string): NavItem => ({ label, id, matches: (x) => x === id });
  return [
    simple('About', 'about'),
    { label: 'Work', id: first, matches: (x) => !!x && x.startsWith('era:') },
    simple('Disaster recovery', 'dr'),
    simple('Agent', 'agent'),
    simple('Certifications', 'certs'),
    simple('Skills', 'skills'),
    simple('Contact', 'contact'),
  ];
}

/** All hotspot ids that have a card, in a sensible reading order. */
export function cardIds(profile: Profile): string[] {
  return ['about', ...profile.eras.map((e) => `era:${e.id}`), 'dr', 'agent', 'certs', 'skills', 'contact'];
}

/** `era:pega` -> `#era-pega`, `about` -> `#about`, null -> ''. */
export function idToHash(id: string | null): string {
  if (!id) return '';
  return `#${id.replace(/^era:/, 'era-')}`;
}

/** `#era-pega` -> `era:pega` if that card exists; unknown or empty -> null. */
export function hashToId(hash: string, profile: Profile): string | null {
  const raw = decodeURIComponent(hash.replace(/^#/, '')).trim().toLowerCase();
  if (!raw) return null;
  const id = raw.startsWith('era-') ? `era:${raw.slice(4)}` : raw;
  return cardIds(profile).includes(id) ? id : null;
}

export function cardFor(id: string, profile: Profile): CardModel | null {
  if (id.startsWith('era:')) {
    const index = profile.eras.findIndex((e) => `era:${e.id}` === id);
    const era = profile.eras[index];
    if (!era) return null;
    const n = profile.eras.length;
    const prevEra = profile.eras[(index - 1 + n) % n]!;
    const nextEra = profile.eras[(index + 1) % n]!;
    const blocks: CardBlock[] = [{ type: 'text', text: era.summary, lead: true }];
    if (era.metrics.length) blocks.push({ type: 'metrics', items: era.metrics });
    if (era.highlights.length) blocks.push({ type: 'list', title: 'Highlights', items: era.highlights });
    if (era.projects.length) blocks.push({ type: 'projects', title: 'Projects', items: era.projects });
    return {
      id,
      kicker: `Work ${index + 1} of ${n} · ${era.period}`,
      title: era.company,
      subtitle: era.location ? `${era.role} · ${era.location}` : era.role,
      accent: era.accent,
      blocks,
      eraNav: {
        index,
        count: n,
        prev: { id: `era:${prevEra.id}`, label: prevEra.company },
        next: { id: `era:${nextEra.id}`, label: nextEra.company },
      },
    };
  }
  switch (id) {
    case 'about': {
      const blocks: CardBlock[] = [
        { type: 'text', text: profile.about, lead: true },
        {
          type: 'facts',
          items: [
            { label: 'Based in', value: profile.location },
            ...profile.education.map((e) => ({ label: 'Education', value: `${e.degree}, ${e.institution} (${e.period})` })),
            { label: 'Languages', value: profile.languages.map((l) => `${l.name} (${l.level})`).join(', ') },
          ],
        },
      ];
      return { id, kicker: 'About', title: profile.name, subtitle: profile.headline, tagline: profile.tagline, blocks };
    }
    case 'dr':
    case 'agent': {
      const f = profile.flagships[id];
      const blocks: CardBlock[] = [
        { type: 'text', text: f.tagline, lead: true },
        { type: 'facts', items: [{ label: 'Role', value: f.role }] },
        { type: 'text', text: f.summary },
      ];
      if (f.metrics.length) blocks.push({ type: 'metrics', items: f.metrics });
      if (f.points.length) blocks.push({ type: 'list', title: 'Key points', items: f.points });
      const era = profile.eras.find((e) => e.id === f.era);
      return {
        id,
        kicker: id === 'dr' ? 'Flagship · Holo-table' : 'Flagship · Agent orb',
        title: f.title,
        subtitle: era ? `${era.company} · ${era.period}` : undefined,
        accent: era?.accent,
        blocks,
      };
    }
    case 'certs':
      return {
        id,
        kicker: `Credentials · ${profile.certifications.length}`,
        title: 'Certifications',
        blocks: [
          {
            type: 'certs',
            items: profile.certifications.map((c) => ({
              name: c.name,
              issuer: c.issuer,
              ...(c.badge ? { badge: { src: c.badge, alt: `${c.name} badge` } } : {}),
            })),
          },
        ],
      };
    case 'skills':
      return {
        id,
        kicker: 'Shelf · Skills',
        title: 'Skills and domains',
        blocks: [
          { type: 'groups', title: 'Skills', groups: profile.skills.map((s) => ({ title: s.title, items: s.items })) },
          { type: 'groups', title: 'Domains', groups: profile.domains.map((d) => ({ title: d.name, items: d.examples })) },
        ],
      };
    case 'contact':
      return {
        id,
        kicker: 'Contact',
        title: 'Get in touch',
        blocks: [
          { type: 'text', text: profile.status, lead: true },
          { type: 'links', items: profile.links.filter((l) => l.public === true) },
        ],
      };
    default:
      return null;
  }
}
