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
  { id: 'reef', name: 'Reef', blurb: 'A sea cut from coloured paper. Fish dart and jellyfish fold on the hits.', ui: ['#22579a', '#f7f2e6', '#f2b632', '#12294c'], lyrics: ['#f7f2e6', '#173a72', '#f2b632'], build: reef },
  { id: 'northlight', name: 'Northlight', blurb: 'A birch wood in snow. Trunks shiver like strings and drop their snow.', ui: ['#22303c', '#eef0ec', '#a9d6ab', '#14201a'], lyrics: ['#f4f3ee', '#1a2530', '#b7dfb6'], build: northlight },
  { id: 'organ', name: 'Pipe organ', blurb: 'Tin pipes and oak in a sunlit hall. Pipes rise as their notes sound.', ui: ['#5a3a22', '#f6ecd8', '#e0b85a', '#2a1a0e'], lyrics: ['#fbf4e4', '#3a281a', '#efc25c'], build: organ },
  { id: 'galaxy', name: 'Orrery', blurb: 'A brass model of the planets inside an old star atlas. It ticks with the beat.', ui: ['#14273f', '#f0e6cd', '#d9a648', '#1a1408'], lyrics: ['#f5ecd6', '#0e1b2c', '#e6b04e'], build: galaxy },
  { id: 'meadow', name: 'Meadow', blurb: 'A track through ripe wheat. Hits send gusts across the field.', ui: ['#ead9a6', '#33311f', '#c2341d', '#fff6e4'], lyrics: ['#2c2a1c', '#fff8e6', '#c2341d'], build: meadow },
  { id: 'slipstream', name: 'Slipstream', blurb: 'Standing on a truck on the night road. Skip it if VR motion makes you queasy.', ui: ['#262a2d', '#f1ebdd', '#e9a13b', '#22180a'], lyrics: ['#f8f1e1', '#1b1e20', '#f0ab45'], build: slipstream },
];
