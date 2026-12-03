/**
 * Static page (T4): the full site as semantic, accessible HTML.
 *
 * Pure function: no DOM, no browser globals, safe to run in Node at build
 * time (the prerender plugin injects its output into <main id="static">).
 * Every string comes from `profile` and is HTML-escaped. Only links with
 * `public: true` may appear in the output.
 *
 * Section ids match the 3D deep links: about, work, era-<id>, dr, agent,
 * certs, skills, contact (plus domains and education).
 */
import type { Certification, Era, Flagship, Metric, Profile, Project } from '../content/types';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const e = escapeHtml;

/** Only accept #rrggbb accents, so a profile value can never break out of a style attribute. */
function safeColour(c: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#5fd4ff';
}

/** Only http(s) links are rendered; anything else (mailto:, javascript:) is dropped. */
function safeHref(href: string): string | null {
  return /^https?:\/\//i.test(href) ? href : null;
}

function list(items: string[], cls = ''): string {
  if (!items.length) return '';
  return `<ul${cls ? ` class="${cls}"` : ''}>${items.map((i) => `<li>${e(i)}</li>`).join('')}</ul>`;
}

function metrics(ms: Metric[], cls = 'st-metrics'): string {
  if (!ms.length) return '';
  return `<dl class="${cls}">${ms
    .map((m) => `<div class="st-metric"><dt>${e(m.label)}</dt><dd>${e(m.value)}</dd></div>`)
    .join('')}</dl>`;
}

function sectionHead(id: string, n: number, title: string, lede?: string): string {
  const num = String(n).padStart(2, '0');
  return `<header class="st-section-head">
<p class="st-num" aria-hidden="true">${num}</p>
<h2 id="${id}-h">${e(title)}</h2>${lede ? `\n<p class="st-lede">${e(lede)}</p>` : ''}
</header>`;
}

function renderProject(p: Project): string {
  const meta = [p.client, p.period, p.role].filter((x): x is string => !!x);
  return `<li class="st-project">
<h4>${e(p.name)}</h4>${meta.length ? `\n<p class="st-project-meta">${meta.map(e).join('<span aria-hidden="true"> / </span>')}</p>` : ''}
<p>${e(p.summary)}</p>${p.outcome ? `\n<p class="st-outcome"><span class="st-label">Outcome</span> ${e(p.outcome)}</p>` : ''}
</li>`;
}

function renderEra(era: Era): string {
  const current = era.end === null;
  return `<li class="st-era${current ? ' is-current' : ''}" id="era-${e(era.id)}" style="--era: ${safeColour(era.accent)}">
<article aria-labelledby="era-${e(era.id)}-h">
<p class="st-era-period"><time>${e(era.period)}</time>${current ? ' <span class="st-pill">Current</span>' : ''}</p>
<h3 id="era-${e(era.id)}-h"><span class="st-era-role">${e(era.role)}</span> <span class="st-era-company">${e(era.company)}</span></h3>${era.location ? `\n<p class="st-era-loc">${e(era.location)}</p>` : ''}
<p class="st-era-summary">${e(era.summary)}</p>
${list(era.highlights, 'st-highlights')}
${metrics(era.metrics)}
${
  era.projects.length
    ? `<h4 class="st-sub">Notable projects</h4>\n<ul class="st-projects">${era.projects.map(renderProject).join('\n')}</ul>`
    : ''
}
</article>
</li>`;
}

function renderFlagship(f: Flagship, profile: Profile): string {
  const era = profile.eras.find((x) => x.id === f.era);
  return `<article class="st-flagship" id="${e(f.id)}" aria-labelledby="${e(f.id)}-h">
<p class="st-kicker">${e(f.role)}${era ? ` <span aria-hidden="true">/</span> ${e(era.company)}` : ''}</p>
<h3 id="${e(f.id)}-h">${e(f.title)}</h3>
<p class="st-tagline">${e(f.tagline)}</p>
${metrics(f.metrics, 'st-metrics st-metrics-xl')}
<p>${e(f.summary)}</p>
${list(f.points, 'st-points')}
</article>`;
}

function renderCert(c: Certification): string {
  // Rendered once and read as-is: name, then issuer. No status wording.
  const badge = c.badge
    ? `<img class="st-cert-badge" src="${e(c.badge)}" alt="${e(`${c.name} badge`)}" width="96" height="96" loading="lazy" decoding="async">\n`
    : '';
  return `<li class="st-cert${c.badge ? ' has-badge' : ''}">
${badge}<span class="st-cert-name">${e(c.name)}</span>
<span class="st-cert-issuer">${e(c.issuer)}</span>
</li>`;
}

interface NavItem {
  id: string;
  label: string;
}

export function renderStaticHtml(profile: Profile): string {
  const links = profile.links
    .filter((l) => l.public === true)
    .map((l) => ({ ...l, href: safeHref(l.href) }))
    .filter((l): l is typeof l & { href: string } => l.href !== null);
  const hasEdu = profile.education.length > 0 || profile.languages.length > 0;
  const eduTitle =
    profile.education.length && profile.languages.length
      ? 'Education and languages'
      : profile.education.length
        ? 'Education'
        : 'Languages';

  const nav: NavItem[] = [
    { id: 'about', label: 'About' },
    { id: 'work', label: 'Work' },
    { id: 'flagships', label: 'Flagships' },
    { id: 'certs', label: 'Certifications' },
    { id: 'skills', label: 'Skills' },
    ...(profile.domains.length ? [{ id: 'domains', label: 'Domains' }] : []),
    ...(hasEdu ? [{ id: 'education', label: eduTitle.split(' ')[0]! }] : []),
    { id: 'contact', label: 'Contact' },
  ];
  let n = 0;
  const num = () => ++n;

  return `<a class="st-skip" href="#about">Skip to content</a>
<div class="st-notice" id="st-notice" role="status" hidden>
<p>You are reading the static version of this site. A 3D version is also available.</p>
<a href="?room=1">Enter the 3D room</a>
<button type="button" class="st-notice-close" data-st-dismiss aria-label="Dismiss notice">&#215;</button>
</div>
<header class="st-hero" id="top">
<p class="st-kicker st-hero-kicker"><span class="st-dot" aria-hidden="true"></span>${e(profile.location)}</p>
<h1>${e(profile.name)}</h1>
<p class="st-headline">${e(profile.headline)}</p>
<p class="st-hero-tagline">${e(profile.tagline)}</p>
<p class="st-hero-actions"><a class="st-enter" href="?room=1"><span>Enter the 3D room</span> <span class="st-arrow" aria-hidden="true">&#8594;</span></a>${
    links.length ? `<span class="st-hero-links">${links.map((l) => `<a href="${e(l.href)}" rel="me noopener">${e(l.label)}</a>`).join('')}</span>` : ''
  }</p>
</header>
<nav class="st-nav" aria-label="Sections">
<ul>${nav.map((i) => `<li><a href="#${i.id}">${e(i.label)}</a></li>`).join('')}</ul>
</nav>
<section class="st-section" id="about" aria-labelledby="about-h">
${sectionHead('about', num(), 'About')}
<div class="st-body">
<p class="st-about">${e(profile.about)}</p>
</div>
</section>
<section class="st-section" id="work" aria-labelledby="work-h">
${sectionHead('work', num(), 'Work')}
<div class="st-body">
<ol class="st-timeline">
${profile.eras.map(renderEra).join('\n')}
</ol>
</div>
</section>
<section class="st-section" id="flagships" aria-labelledby="flagships-h">
${sectionHead('flagships', num(), 'Flagship projects')}
<div class="st-body st-flagships">
${renderFlagship(profile.flagships.dr, profile)}
${renderFlagship(profile.flagships.agent, profile)}
</div>
</section>
<section class="st-section" id="certs" aria-labelledby="certs-h">
${sectionHead('certs', num(), 'Certifications')}
<div class="st-body">
<ul class="st-certs" aria-labelledby="certs-h">${profile.certifications.map(renderCert).join('\n')}</ul>
</div>
</section>
<section class="st-section" id="skills" aria-labelledby="skills-h">
${sectionHead('skills', num(), 'Skills')}
<div class="st-body st-skills">
${profile.skills
  .map(
    (g) => `<div class="st-skill-group" id="skills-${e(g.id)}">
<h3 class="st-sub">${e(g.title)}</h3>
${list(g.items, 'st-chips')}
</div>`,
  )
  .join('\n')}
</div>
</section>${
    profile.domains.length
      ? `
<section class="st-section" id="domains" aria-labelledby="domains-h">
${sectionHead('domains', num(), 'Domains')}
<div class="st-body">
<dl class="st-domains">${profile.domains
          .map((d) => `<div><dt>${e(d.name)}</dt><dd>${e(d.examples.join(', '))}</dd></div>`)
          .join('')}</dl>
</div>
</section>`
      : ''
  }${
    hasEdu
      ? `
<section class="st-section" id="education" aria-labelledby="education-h">
${sectionHead('education', num(), eduTitle)}
<div class="st-body st-edu">${
          profile.education.length
            ? `
<ul class="st-edu-list">${profile.education
                .map(
                  (ed) =>
                    `<li><span class="st-edu-degree">${e(ed.degree)}</span><span class="st-edu-inst">${e(ed.institution)}</span><time class="st-mono">${e(ed.period)}</time></li>`,
                )
                .join('')}</ul>`
            : ''
        }${
          profile.languages.length
            ? `
<dl class="st-langs">${profile.languages
                .map((l) => `<div><dt>${e(l.name)}</dt><dd>${e(l.level)}</dd></div>`)
                .join('')}</dl>`
            : ''
        }
</div>
</section>`
      : ''
  }
<section class="st-section" id="contact" aria-labelledby="contact-h">
${sectionHead('contact', num(), 'Contact')}
<div class="st-body">
<p class="st-contact-status">${e(profile.status)}</p>
<ul class="st-contact">${links
    .map(
      (l) =>
        `<li><a href="${e(l.href)}" rel="me noopener"><span class="st-contact-label">${e(l.label)}</span><span class="st-contact-href">${e(l.href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</span></a></li>`,
    )
    .join('')}</ul>
</div>
</section>
<footer class="st-footer">
<p>${e(profile.name)} <span aria-hidden="true">/</span> ${e(profile.headline)}</p>
<p><a class="st-enter st-enter-small" href="?room=1">Enter the 3D room <span aria-hidden="true">&#8594;</span></a> <a href="#top">Back to top</a></p>
</footer>`;
}
