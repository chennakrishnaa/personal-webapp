/**
 * DOM overlay UI (T3): HUD, navigation, content card, hover label, hint and
 * intro overlay. Rendered into the #ui root; the 3D canvas sits underneath.
 * All text is set with textContent (never innerHTML).
 */
import './ui.css';
import type { Profile } from '../content/types';
import { cardFor, navItems, type CardBlock, type CardModel } from './content';

export interface UiCallbacks {
  /** Ask the experience to focus a hotspot (or null for home). */
  navigate(id: string | null): void;
}

export interface Ui {
  /** Show the card for id, or close it for null. Returns false if id has no card. */
  show(id: string | null): boolean;
  setHover(label: string | null, x?: number, y?: number): void;
  /** First interaction happened: fade the hint. */
  interacted(): void;
  /** First frame rendered: fade the intro overlay. */
  ready(): void;
  /** Size of the open card in CSS px and whether it is a bottom sheet; null when closed. */
  cardSize(): { w: number; h: number; sheet: boolean } | null;
  dispose(): void;
}

type Attrs = Record<string, string | boolean | undefined>;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

const HINT_KEY = 'cp:hint-seen';

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, v: string): void {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
}

function renderBlock(b: CardBlock): HTMLElement {
  switch (b.type) {
    case 'text':
      return h('p', { class: b.lead ? 'cp-lead' : 'cp-text' }, b.text);
    case 'list':
      return h(
        'section',
        { class: 'cp-block' },
        h('h3', { class: 'cp-h3' }, b.title),
        h('ul', { class: 'cp-list' }, ...b.items.map((i) => h('li', {}, i))),
      );
    case 'metrics':
      return h(
        'dl',
        { class: 'cp-metrics' },
        ...b.items.map((m) => h('div', { class: 'cp-metric' }, h('dt', {}, m.label), h('dd', {}, m.value))),
      );
    case 'projects':
      return h(
        'section',
        { class: 'cp-block' },
        h('h3', { class: 'cp-h3' }, b.title),
        ...b.items.map((p) => {
          const meta = [p.client, p.role, p.period].filter(Boolean).join(' · ');
          return h(
            'article',
            { class: 'cp-project' },
            h('h4', {}, p.name),
            meta ? h('p', { class: 'cp-meta' }, meta) : null,
            h('p', {}, p.summary),
            p.outcome ? h('p', { class: 'cp-outcome' }, p.outcome) : null,
          );
        }),
      );
    case 'certs':
      return h(
        'ul',
        { class: 'cp-certs' },
        ...b.items.map((c) =>
          h(
            'li',
            { class: c.badge ? 'cp-cert has-badge' : 'cp-cert' },
            c.badge
              ? h('img', { class: 'cp-cert-badge', src: c.badge.src, alt: c.badge.alt, width: '64', height: '64', decoding: 'async' })
              : null,
            h('span', { class: 'cp-cert-name' }, c.name),
            h('span', { class: 'cp-meta' }, c.issuer),
          ),
        ),
      );
    case 'groups':
      return h(
        'section',
        { class: 'cp-block' },
        h('h3', { class: 'cp-h3' }, b.title),
        ...b.groups.map((g) =>
          h(
            'div',
            { class: 'cp-group' },
            h('h4', {}, g.title),
            h('ul', { class: 'cp-tags' }, ...g.items.map((i) => h('li', {}, i))),
          ),
        ),
      );
    case 'links':
      return h(
        'ul',
        { class: 'cp-links' },
        ...b.items.map((l) =>
          h(
            'li',
            {},
            h(
              'a',
              { href: l.href, target: '_blank', rel: 'noopener noreferrer', class: 'cp-link' },
              h('span', {}, l.label),
              h('span', { class: 'cp-meta' }, l.href.replace(/^https?:\/\//, '').replace(/\/$/, '')),
            ),
          ),
        ),
      );
    case 'facts':
      return h(
        'dl',
        { class: 'cp-facts' },
        ...b.items.map((f) => h('div', {}, h('dt', {}, f.label), h('dd', {}, f.value))),
      );
  }
}

export function createUi(root: HTMLElement, profile: Profile, cb: UiCallbacks): Ui {
  const container = h('div', { class: 'cp-ui' });

  // Intro overlay
  const intro = h(
    'div',
    { class: 'cp-intro', 'aria-hidden': 'true' },
    h('div', { class: 'cp-intro-inner' }, h('span', { class: 'cp-intro-name' }, profile.name), h('span', { class: 'cp-intro-bar' })),
  );

  // HUD
  const nav = navItems(profile);
  const navButtons = nav.map((item) => {
    const b = h('button', { type: 'button', class: 'cp-nav-btn', 'data-nav': item.label }, item.label);
    b.addEventListener('click', () => cb.navigate(item.id));
    return b;
  });
  const hud = h(
    'header',
    { class: 'cp-hud' },
    h(
      'div',
      { class: 'cp-brand' },
      // The page heading in room mode (#static, with its own h1, is display: none here).
      h('h1', { class: 'cp-name' }, profile.name),
      h('p', { class: 'cp-headline' }, profile.headline),
    ),
    h('nav', { class: 'cp-nav', 'aria-label': 'Sections' }, h('ul', {}, ...navButtons.map((b) => h('li', {}, b)))),
  );
  const staticLink = h('a', { class: 'cp-static-link', href: '?room=0' }, 'Static version');

  // Hint
  const hint = h('p', { class: 'cp-hint', role: 'note' }, 'Click an object, or drag to look around');
  let hintSeen = storageGet(HINT_KEY) === '1';
  if (hintSeen) hint.hidden = true;

  // Hover label
  const hover = h('div', { class: 'cp-hover', 'aria-hidden': 'true' });
  hover.hidden = true;

  // Card
  const cardTitleId = 'cp-card-title';
  const card = h('section', { class: 'cp-card', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': cardTitleId });
  card.hidden = true;
  const live = h('div', { class: 'cp-sr', 'aria-live': 'polite' });

  container.append(intro, hud, staticLink, hint, hover, card, live);
  root.append(container);

  let currentId: string | null = null;
  let returnFocus: HTMLElement | null = null;

  const setNavCurrent = (id: string | null) => {
    nav.forEach((item, i) => {
      const b = navButtons[i]!;
      if (item.matches(id)) {
        b.setAttribute('aria-current', 'true');
        // Keep the current entry visible when the nav is a scrolling row.
        const row = b.closest('ul');
        if (row && row.scrollWidth > row.clientWidth) {
          const r = b.getBoundingClientRect();
          const rr = row.getBoundingClientRect();
          if (r.left < rr.left || r.right > rr.right - 24) row.scrollLeft += r.left - rr.left - 8;
        }
      }
      else b.removeAttribute('aria-current');
    });
  };

  const buildCard = (m: CardModel) => {
    card.replaceChildren();
    card.style.setProperty('--cp-accent', m.accent ?? '#5fd4ff');
    card.dataset.card = m.id;
    const close = h('button', { type: 'button', class: 'cp-close', 'aria-label': 'Close card and return to the room' });
    close.append(h('span', { 'aria-hidden': 'true' }, '×'));
    close.addEventListener('click', () => cb.navigate(null));
    const title = h('h2', { id: cardTitleId, class: 'cp-title', tabindex: '-1' }, m.title);
    const head = h(
      'div',
      { class: 'cp-card-head' },
      h('div', {}, h('p', { class: 'cp-kicker' }, m.kicker), title, m.subtitle ? h('p', { class: 'cp-subtitle' }, m.subtitle) : null, m.tagline ? h('p', { class: 'cp-tagline' }, m.tagline) : null),
      close,
    );
    const body = h('div', { class: 'cp-card-body' }, ...m.blocks.map(renderBlock));
    card.append(head, body);
    if (m.eraNav) {
      const { prev, next } = m.eraNav;
      const prevBtn = h(
        'button',
        { type: 'button', class: 'cp-step', 'data-step': 'prev', 'aria-label': `Previous era: ${prev.label}` },
        h('span', { 'aria-hidden': 'true' }, '←'),
        h('span', { class: 'cp-step-label' }, prev.label),
      );
      const nextBtn = h(
        'button',
        { type: 'button', class: 'cp-step', 'data-step': 'next', 'aria-label': `Next era: ${next.label}` },
        h('span', { class: 'cp-step-label' }, next.label),
        h('span', { 'aria-hidden': 'true' }, '→'),
      );
      prevBtn.addEventListener('click', () => cb.navigate(prev.id));
      nextBtn.addEventListener('click', () => cb.navigate(next.id));
      const dots = h(
        'span',
        { class: 'cp-dots', 'aria-hidden': 'true' },
        ...Array.from({ length: m.eraNav.count }, (_, i) => h('i', { class: i === m.eraNav!.index ? 'on' : '' })),
      );
      card.append(h('div', { class: 'cp-card-foot' }, prevBtn, dots, nextBtn));
    }
    return title;
  };

  const show = (id: string | null): boolean => {
    const m = id ? cardFor(id, profile) : null;
    if (!m) {
      if (currentId !== null) {
        currentId = null;
        card.hidden = true;
        card.replaceChildren();
        container.classList.remove('has-card');
        setNavCurrent(null);
        const r = returnFocus;
        returnFocus = null;
        if (r && r.isConnected && !r.hidden) r.focus({ preventScroll: true });
      }
      return id === null;
    }
    const wasOpen = currentId !== null;
    const active = document.activeElement as HTMLElement | null;
    const step = active?.closest<HTMLElement>('.cp-step')?.dataset.step;
    if (!wasOpen) returnFocus = active && active !== document.body && !card.contains(active) ? active : null;
    currentId = m.id;
    const title = buildCard(m);
    card.hidden = false;
    card.scrollTop = 0;
    container.classList.add('has-card');
    setNavCurrent(m.id);
    live.textContent = `${m.title} opened`;
    const stepBtn = step ? card.querySelector<HTMLElement>(`[data-step="${step}"]`) : null;
    (stepBtn ?? title).focus({ preventScroll: true });
    return true;
  };

  const onKey = (e: KeyboardEvent) => {
    if (!hintSeen) ui.interacted();
    if (e.key === 'Escape' && currentId !== null) {
      e.preventDefault();
      cb.navigate(null);
    }
  };
  document.addEventListener('keydown', onKey);

  let introTimer = 0;
  const ui: Ui = {
    show,
    setHover(label, x = 0, y = 0) {
      if (!label) {
        hover.hidden = true;
        return;
      }
      hover.textContent = label;
      hover.hidden = false;
      hover.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
    },
    interacted() {
      if (hintSeen) return;
      hintSeen = true;
      storageSet(HINT_KEY, '1');
      hint.classList.add('is-gone');
      window.setTimeout(() => (hint.hidden = true), 700);
    },
    ready() {
      if (intro.classList.contains('is-gone')) return;
      intro.classList.add('is-gone');
      introTimer = window.setTimeout(() => intro.remove(), 900);
    },
    cardSize() {
      if (currentId === null || card.hidden) return null;
      return { w: card.offsetWidth, h: card.offsetHeight, sheet: window.innerWidth <= 720 };
    },
    dispose() {
      window.clearTimeout(introTimer);
      document.removeEventListener('keydown', onKey);
      container.remove();
    },
  };
  return ui;
}
