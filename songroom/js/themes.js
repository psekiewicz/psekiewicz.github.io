// The places to stand. Each build() returns { objects, backdrop, update? }.
// `backdrop` (sky, ground) is hidden when the theme plays in the viewer's own room.
import paint from './paint.js';
import reef from './themes/reef.js';
import northlight from './themes/northlight.js';
import organ from './themes/organ.js';
import galaxy from './themes/galaxy.js';
import meadow from './themes/meadow.js';
import slipstream from './themes/slipstream.js';

// ui: panel, ink, accent, text on accent. hues: hue shift for each of the four looks. guests: colours, and whether they glow. lyrics: letters, outline, the word being sung
export const THEMES = [
  { id: 'paint', name: 'Wet paint', blurb: 'A white void the song fills with stripes. Puddles leap and splats fly on every hit.', ui: ['#1230d8', '#ffffff', '#ffd21f', '#101a5c'], hues: [0, 0, 0, 0], guests: [['#ff2e1f', '#0a3cff', '#ffc400'], false], lyrics: ['#141414', '#ffffff', '#1230d8'], build: paint },
  { id: 'reef', name: 'Reef', blurb: 'Thousands of fish circle you and flash with every hit, under jellyfish.', ui: ['#06344f', '#e6fbf7', '#ff7fa6', '#2b0214'], hues: [0, .55, -.5, 1], guests: [['#ff7fa6', '#9ff5ff', '#fff1b8'], true], lyrics: ['#ffffff', '#032238', '#ffa3bf'], build: reef },
  { id: 'northlight', name: 'Northlight', blurb: 'Black ice that cracks with light. Crystals burst out of it under an aurora.', ui: ['#0f1f45', '#e9f3ff', '#43eaa6', '#02231a'], hues: [0, .7, -.7, 1.5], guests: [['#43eaa6', '#9fd8ff', '#e2a6ff'], true], lyrics: ['#ffffff', '#07122e', '#5cf2b3'], build: northlight },
  { id: 'organ', name: 'Pipe organ', blurb: 'Brass pipes shoot up with their notes and breathe fire on the hits.', ui: ['#4a0f1c', '#ffeed2', '#f0b04a', '#2a0a05'], hues: [0, -.22, .14, 2.2], guests: [['#ffd48a', '#ff8a3d', '#fff3d6'], true], lyrics: ['#fff3d6', '#2b0710', '#ffb84d'], build: organ },
  { id: 'galaxy', name: 'Galaxy', blurb: 'A black hole hangs ahead of you. Hits send rings through the stars.', ui: ['#2a1450', '#f4eaff', '#ff8f7a', '#2a0713'], hues: [0, .8, -.8, 1.7], guests: [['#ffe2ad', '#ff8f7a', '#9db4ff'], true], lyrics: ['#ffffff', '#14082b', '#ffa08c'], build: galaxy },
  { id: 'meadow', name: 'Meadow', blurb: 'Tulip fields to the horizon. Rows leap, butterflies rise, balloons puff.', ui: ['#fff0c4', '#173a22', '#d8321f', '#ffffff'], hues: [0, -.1, .1, .08], guests: [['#ffffff', '#ff5fa0', '#ffc928'], false], lyrics: ['#173a22', '#fffbe8', '#d8321f'], build: meadow },
  { id: 'slipstream', name: 'Slipstream', blurb: 'A neon road at speed. Skip it if VR motion makes you queasy.', ui: ['#1c0f66', '#fdeeff', '#ff7a2f', '#260600'], hues: [0, .8, -.9, -1.7], guests: [['#fff0a8', '#ff7a2f', '#ff8ad8'], true], lyrics: ['#ffffff', '#0d0635', '#ffc14d'], build: slipstream },
];
