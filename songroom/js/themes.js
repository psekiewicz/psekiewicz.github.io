// The places to stand. Each build() returns { objects, backdrop, update? }.
// `backdrop` (sky, ground) is hidden when the theme plays in the viewer's own room.
import paint from './paint.js';
import reef from './themes/reef.js';
import northlight from './themes/northlight.js';
import organ from './themes/organ.js';
import galaxy from './themes/galaxy.js';
import meadow from './themes/meadow.js';
import slipstream from './themes/slipstream.js';

// ui: panel, ink, accent, text on accent. lyrics: letters, outline, the word being sung
export const THEMES = [
  { id: 'paint', name: 'Wet paint', blurb: 'A white room the song paints. Every hard hit throws a splat.', ui: ['#1d1c1a', '#fbf7ee', '#f2b705', '#1d1c1a'], lyrics: ['#1d1c1a', '#ffffff', '#d9391e'], build: paint },
  { id: 'reef', name: 'Reef', blurb: 'A sea of wool. Currents, weed, fish and jellyfish, all coloured yarn.', ui: ['#0f4557', '#f6e7c8', '#f3b53a', '#12303a'], lyrics: ['#fbf1da', '#0c3240', '#f3b53a'], build: reef },
  { id: 'northlight', name: 'Northlight', blurb: 'Curtains of crayon strokes over hills drawn line by line.', ui: ['#14263b', '#f1efe4', '#7ee08a', '#0e1f16'], lyrics: ['#f7f3e3', '#0d1b2c', '#f3e35b'], build: northlight },
  { id: 'organ', name: 'Strings', blurb: 'Coloured cords pulled tight all around you. Each one plays its own note.', ui: ['#1b3a6b', '#fbf3df', '#eeb03f', '#1d1a14'], lyrics: ['#fdf6e4', '#2a2320', '#f2b632'], build: organ },
  { id: 'galaxy', name: 'Orbits', blurb: 'Hoops of wire carry the song round you, past planets wound from string.', ui: ['#15213d', '#f4ead2', '#f4b942', '#1b1710'], lyrics: ['#fbf2dc', '#14203a', '#f4b942'], build: galaxy },
  { id: 'meadow', name: 'Meadow', blurb: 'Rows of coloured stalks. Hits send gusts across them, the wind curls above.', ui: ['#1f4a5e', '#fbf4e2', '#f5b61f', '#20200f'], lyrics: ['#ffffff', '#1c3d4d', '#f5b61f'], build: meadow },
  { id: 'slipstream', name: 'Slipstream', blurb: 'Fly along with bundles of cable. Skip it if VR motion makes you queasy.', ui: ['#1f2124', '#f5efe0', '#f2b21b', '#1c1708'], lyrics: ['#fbf4e4', '#1b1d20', '#f2b21b'], build: slipstream },
];
