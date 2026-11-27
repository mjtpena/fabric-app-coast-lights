/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-keeper', name: 'Nora Lindholm', email: 'nora@example.com', isAdmin: true, role: 'Keeper' },
  { sub: 'demo-organiser', name: 'Devon Patel', email: 'devon@example.com', isAdmin: false, role: 'Organiser' },
  { sub: 'demo-viewer', name: 'Clara Okafor', email: 'clara@example.com', isAdmin: false, role: 'Viewer' },
];

export const config: AppConfig<Schema> = {
  appId: 'coast-lights',
  title: 'Coast Lights',
  tagline: 'community highlights capsule',
  accent: 'cyan',
  logoPaths: [
    'M12 3v3',
    'M9 9h6l1 11H8L9 9Z',
    'M7 20h10',
    'M4 7l3 1.5',
    'M20 7l-3 1.5',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Coastline', end: true },
    { to: '/lamp-room', label: 'Lamp room' },
    { to: '/buoys', label: 'Buoys' },
    { to: '/chest', label: "Keeper's chest" },
    { to: '/chart-room', label: 'Chart room' },
    { to: '/about', label: 'About' },
  ],
};
