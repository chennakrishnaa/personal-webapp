/**
 * Entry point. Decides between the 3D room and the static page.
 *
 *   ?room=1  -> force 3D room
 *   ?room=0  -> force static page
 *   default  -> room if WebGL2 is available and the user has not asked for
 *               reduced data (prefers-reduced-data: reduce); else static.
 *
 * <html data-mode> and data-static-reason are set before first paint by the inline
 * script in index.html; main.ts reads the mode and only adds reason "room-failed". The 3D code (three.js and all of
 * room/exhibits/experience) is only loaded in room mode, via dynamic import.
 */
import './styles.css';
import type { Quality } from './contract';

export type Mode = 'room' | 'static';

export type StaticReason = 'param' | 'no-webgl2' | 'reduced-data' | 'room-failed';

/**
 * The mode is decided before first paint by the inline script in index.html's <head>
 * (the single copy of the rules); this only reads it. Missing means static.
 */
export function readMode(root: HTMLElement = document.documentElement): Mode {
  return root.dataset.mode === 'room' ? 'room' : 'static';
}

function decideQuality(): Quality {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const cores = navigator.hardwareConcurrency ?? 4;
  return { tier: coarse || cores < 4 ? 'low' : 'high', reducedMotion };
}

async function showStatic(reason?: StaticReason): Promise<void> {
  const root = document.documentElement;
  if (reason) root.dataset.staticReason = reason;
  root.dataset.mode = 'static';
  const main = document.getElementById('static');
  // The prerender plugin normally fills this; render client-side as a fallback.
  if (main && !main.querySelector('h1')) {
    const [{ profile }, { renderStaticHtml }] = await Promise.all([
      import('./content/profile'),
      import('./static/render'),
    ]);
    main.innerHTML = renderStaticHtml(profile);
  }
}

async function startRoom(): Promise<void> {
  const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui');
  if (!canvas || !uiRoot) throw new Error('missing #scene or #ui');
  document.documentElement.dataset.mode = 'room';
  const quality = decideQuality();
  const [{ profile }, { createRoom }, { createExhibits }, { createExperience }] = await Promise.all([
    import('./content/profile'),
    import('./room'),
    import('./exhibits'),
    import('./experience'),
  ]);
  const room = createRoom(quality);
  const exhibits = createExhibits(room.anchors, profile, quality);
  const experience = createExperience({ canvas, uiRoot, room, exhibits, profile, quality });
  experience.start();
  if (import.meta.env.DEV) (window as unknown as { experience: unknown }).experience = experience;
}

if (readMode() === 'room') {
  startRoom().catch((err) => {
    console.warn('3D room failed to start, falling back to static page', err);
    return showStatic('room-failed');
  });
} else {
  void showStatic();
}
