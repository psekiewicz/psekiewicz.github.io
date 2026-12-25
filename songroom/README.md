# Songroom

A VR music visualizer for Meta Quest that runs in the browser. Import a song, pick a theme, stand inside it.
Plain HTML and JavaScript with no build step. Needs HTTPS (GitHub Pages is fine) or `localhost` for VR.

- `js/audio.js`: queue, playback and analysis (64 bands, automatic gain, beats). Songs never leave the device.
- `js/listen.js`: reads a whole song ahead of time: beats, bars, sections, which sections match, builds and drops. Runs in a worker.
- `js/conductor.js`: turns that into cues: four looks, mood, build, drop, and a guest effect every few bars.
- `js/guests.js`: the guest effects, shared by all themes.
- `js/kit.js`: the shared uniforms and GLSL helpers (`spec`, `hist`, `waves`) every theme reads.
- `js/paint.js`: the Wet paint theme.
- `js/themes.js`: the other themes and the list of all of them. To add one, write a `build()` that returns `{ objects, backdrop }` and list it in `THEMES`.
- `js/panel.js`: the control panel inside the headset.
- `js/main.js`: page, renderer, WebXR session and controllers.
- `vendor/`: three.js r188, minified with esbuild (MIT). `fonts/`: Anybody (OFL).

In the headset: trigger or pinch opens the panel, thumbstick left/right changes theme, A or X plays and pauses, B or Y toggles the panel.
