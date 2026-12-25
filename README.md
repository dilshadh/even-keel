# Corvyx Play

The games site at play.corvyx.in (GitHub Pages, `CNAME`). `index.html` is the landing page listing the games; `img/` holds their pictures.

## Even Keel (`even-keel/`)
A browser puzzle game: load weighted crates onto a ship without tipping it over. Plain HTML, CSS and JavaScript, no build step.

- `index.html`, `core.js` (rules, levels, daily ship), `game.js` (drawing, input, sound)
- `fonts/`: Lilita One and Nunito, SIL Open Font License 1.1 (the landing page uses them too)

## Mountain Temple (`mountain-temple/`)
A 3D martial-arts adventure in five missions, served at play.corvyx.in/mountain-temple/. Plain HTML and JavaScript modules with three.js (MIT, `lib/THREE-LICENSE.txt`), no build step.
- Character voices in `voices/` were made with Kokoro-82M (Apache 2.0) and Chatterbox (MIT). The narrator (`el-*.mp3`) is an ElevenLabs voice made on a free ElevenLabs account, credited on the title screen; it needs a paid ElevenLabs plan before the site earns money.
