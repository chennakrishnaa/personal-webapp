/**
 * Exhibits (T2): the content objects. Each exhibit is built in its anchor's
 * local space and added as a child of that anchor (so it inherits the room's
 * placement); `group` is kept for the contract and holds nothing by default.
 *
 *   about   -> monitor    ultrawide monitor with an animated About screen
 *   era:*   -> rack       one hot-swap blade per era, profile order, top down
 *   dr      -> holoTable  two-region DR projection with metric labels
 *   agent   -> agentOrb   pulsing agent orb with tool-call rings and readout
 *   certs   -> certWall   backlit frames, all lit alike, name and issuer only
 *   skills  -> shelf      one slab per skill group plus domains
 *   contact -> tablet     public links only
 */
import * as THREE from 'three';
import type { AnchorName, ExhibitsModule, Hotspot, Quality } from '../contract';
import type { Profile } from '../content/types';
import { buildAgent, buildMonitor, buildTablet, type Built } from './desk';
import { buildHolo } from './holo';
import { buildRack } from './rack';
import { buildCerts, buildShelf } from './wall';
import { disposeTree, makeCtx } from './util';

export { certLines } from './wall';

export function createExhibits(
  anchors: Record<AnchorName, THREE.Object3D>,
  profile: Profile,
  q: Quality,
): ExhibitsModule {
  const group = new THREE.Group();
  group.name = 'exhibits';
  const c = makeCtx(q);
  const publicLinks = profile.links.filter((l) => l.public === true);

  const built: Built[] = [
    buildMonitor(anchors.monitor, profile, c),
    buildRack(anchors.rack, profile, c),
    buildHolo(anchors.holoTable, profile, c),
    buildAgent(anchors.agentOrb, profile, c),
    buildCerts(anchors.certWall, profile, c),
    buildShelf(anchors.shelf, profile, c),
    buildTablet(anchors.tablet, profile, publicLinks, c),
  ];
  const hotspots: Hotspot[] = built.flatMap((b) => b.hotspots);

  for (const b of built) {
    b.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = q.tier === 'high' && !(((o as THREE.Mesh).material as THREE.Material).transparent);
      }
    });
  }

  let disposed = false;
  return {
    group,
    hotspots,
    update(t, dt) {
      if (disposed) return;
      for (const b of built) b.update(t, dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const b of built) b.dispose?.();
      for (const b of built) disposeTree(b.root);
      disposeTree(group);
    },
  };
}
