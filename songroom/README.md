# Songroom

A VR music visualizer for Meta Quest that runs in the browser. Import a song, pick a theme, stand inside it.
Plain HTML and JavaScript with no build step. Needs HTTPS (GitHub Pages is fine) or `localhost` for VR.

- `js/audio.js`: queue, playback and analysis (64 bands, automatic gain, beats). Songs never leave the device.
- `js/listen.js`: reads a whole song ahead of time: beats, bars, sections, which sections match, builds and drops. Runs in a worker.
- `js/conductor.js`: turns that into cues: four looks, mood, build, drop, and a visitor every few bars (birds, a whale, a comet).
- `js/lyrics.js`: reads `.lrc` and [`.lyricsfile.yaml`](https://github.com/tranxuanthang/lyricsfile) 1.0. Lyrics pair with the song of the same file name, then by title; a single lyrics file on its own goes to the song that is playing.
- `js/words.js`: draws the lyrics in the scene, one piece of type per word.
- `js/quality.js`: sharpness, detail and frame rate. Auto measures the frame rate and lowers them until movement is smooth.
- `js/kit.js`: the shared uniforms and GLSL helpers (`spec`, `hist`, `waves`, for single hits `struck`, `shock`, and `looks` for a colour in each of the four looks) every theme reads.
- `js/lines.js`: the coloured line every scene but Wet paint is drawn with. A scene gives it a path, a width and a colour for each point along the line; `inks` holds six colours for each of the four looks.
- `js/room.js`: “Play in my room”. Reads walls, ceiling, furniture and the room mesh from the headset (WebXR plane and mesh detection), fits every scene inside them (`inRoom` in `js/kit.js`) and draws lines on the furniture. Room data stays on the headset.
- `js/paint.js` and `js/themes/`: one file per theme.
- `js/themes.js`: the list of themes, with their names and colours. To add one, write a function that returns `{ objects, backdrop, palette }` (`backdrop`: what hides your real room) and list it in `THEMES`.
- `js/panel.js`: the control panel inside the headset.
- `js/main.js`: page, renderer, WebXR session and controllers.
- `vendor/`: three.js r188, minified with esbuild (MIT), and js-yaml 5.6 (MIT), loaded only for YAML lyrics. `fonts/`: Anybody (OFL).

In the headset: trigger or pinch opens the panel, thumbstick left/right changes theme, A or X plays and pauses, B or Y toggles the panel.
