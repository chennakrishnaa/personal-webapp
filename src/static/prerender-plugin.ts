/**
 * Vite plugin (T4 owns this file). In dev and build:
 *  - injects renderStaticHtml(profile) into <main id="static"> of index.html,
 *    so the static version works without JavaScript and is crawlable;
 *  - replaces the <!-- static:head --> marker with title, description,
 *    canonical, Open Graph / Twitter tags and JSON-LD from the profile.
 *
 * vite.config.ts imports this; T4 can change the internals freely without
 * touching vite.config.ts.
 */
import type { Plugin } from 'vite';
import { profile } from '../content/profile.ts';
import { renderHead } from './head.ts';
import { renderStaticHtml } from './render.ts';

const MAIN = /<main\b([^>]*\bid=["']static["'][^>]*)>[\s\S]*?<\/main>/;
const HEAD = /<!--\s*static:head\b[\s\S]*?-->/;

export function injectStatic(html: string): string {
  if (!MAIN.test(html)) {
    throw new Error('prerender-static: <main id="static"> not found in index.html');
  }
  if (!HEAD.test(html)) {
    throw new Error('prerender-static: <!-- static:head --> marker not found in index.html');
  }
  // Function replacers: the rendered HTML may contain "$" sequences that a string replacement would interpret.
  return html
    .replace(HEAD, () => renderHead(profile))
    .replace(MAIN, (_m, attrs: string) => `<main${attrs}>\n${renderStaticHtml(profile)}\n</main>`);
}

export function prerenderStatic(): Plugin {
  return {
    name: 'prerender-static',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => injectStatic(html),
    },
  };
}
