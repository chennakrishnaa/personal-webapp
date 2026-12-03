/**
 * <head> metadata (T4): title, description, canonical, Open Graph, Twitter
 * card, theme colour and JSON-LD Person, all generated from the profile.
 *
 * Pure functions, run in Node by the prerender plugin. JSON-LD carries public
 * links only (as sameAs) and never a telephone number or email address.
 */
import type { Profile } from '../content/types';
import { escapeHtml as e } from './render.ts';

const isHttp = (href: string) => /^https?:\/\//i.test(href);

function publicHttpLinks(profile: Profile) {
  return profile.links.filter((l) => l.public === true && isHttp(l.href));
}

/** Canonical URL: the public website link if there is one. Placeholder until the site's final domain is confirmed. */
export function canonicalUrl(profile: Profile): string | null {
  const site = publicHttpLinks(profile).find((l) => l.kind === 'website');
  if (!site) return null;
  return site.href.endsWith('/') ? site.href : `${site.href}/`;
}

export function pageTitle(profile: Profile): string {
  return `${profile.name}, ${profile.headline}`;
}

export function pageDescription(profile: Profile): string {
  // Tagline first; keep the whole thing near 160 characters.
  return `${profile.tagline} Based in ${profile.location}.`;
}

export function personJsonLd(profile: Profile): Record<string, unknown> {
  const current = profile.eras.find((x) => x.end === null);
  const [locality, country] = profile.location.split(',').map((s) => s.trim());
  const url = canonicalUrl(profile);
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    jobTitle: profile.headline,
    description: profile.tagline,
    address: {
      '@type': 'PostalAddress',
      ...(locality ? { addressLocality: locality } : {}),
      ...(country ? { addressCountry: country } : {}),
    },
    knowsAbout: profile.skills.flatMap((g) => g.items),
    hasCredential: profile.certifications
      .map((c) => ({ '@type': 'EducationalOccupationalCredential', name: c.name, recognizedBy: { '@type': 'Organization', name: c.issuer } })),
    alumniOf: profile.education.map((ed) => ({ '@type': 'CollegeOrUniversity', name: ed.institution })),
    knowsLanguage: profile.languages.map((l) => l.name),
    sameAs: publicHttpLinks(profile).map((l) => l.href),
  };
  if (url) ld.url = url;
  if (current) ld.worksFor = { '@type': 'Organization', name: current.company };
  return ld;
}

/** JSON safe to embed in a <script> element. */
export function jsonLdScript(profile: Profile): string {
  const json = JSON.stringify(personJsonLd(profile))
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  return `<script type="application/ld+json">${json}</script>`;
}

export function renderHead(profile: Profile): string {
  const title = pageTitle(profile);
  const desc = pageDescription(profile);
  const url = canonicalUrl(profile);
  const x = publicHttpLinks(profile).find((l) => l.kind === 'x');
  const handle = x ? x.href.replace(/\/+$/, '').split('/').pop() : undefined;
  return [
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(desc)}" />`,
    `<meta name="author" content="${e(profile.name)}" />`,
    url ? `<link rel="canonical" href="${e(url)}" />` : '',
    `<meta name="theme-color" content="#0e1116" media="(prefers-color-scheme: dark)" />`,
    `<meta name="theme-color" content="#f5f7fa" media="(prefers-color-scheme: light)" />`,
    `<meta name="color-scheme" content="dark light" />`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml" />`,
    `<meta property="og:type" content="profile" />`,
    `<meta property="og:title" content="${e(title)}" />`,
    `<meta property="og:description" content="${e(desc)}" />`,
    url ? `<meta property="og:url" content="${e(url)}" />` : '',
    `<meta property="og:site_name" content="${e(profile.name)}" />`,
    `<meta property="profile:first_name" content="${e(profile.name.split(' ')[0] ?? profile.name)}" />`,
    `<meta property="profile:last_name" content="${e(profile.name.split(' ').slice(1).join(' '))}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${e(title)}" />`,
    `<meta name="twitter:description" content="${e(desc)}" />`,
    handle ? `<meta name="twitter:creator" content="@${e(handle)}" />` : '',
    jsonLdScript(profile),
  ]
    .filter(Boolean)
    .join('\n    ');
}
