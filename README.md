# The Last Beacon

A third-person samurai game for the browser, drawn entirely in coloured letters.

![Toma walks up a ridge of pampas grass at sunset](docs/pictures/ridge.jpg)

Tsushima, November 1274. The invasion fleet has landed and every signal fire on the island is dark. Toma wakes among the dead with one errand left: reach the last beacon and light it. He has eight nights.

| | |
|---|---|
| ![A duel in shallow water under the moon](docs/pictures/shallows.jpg) | ![Maples by the river](docs/pictures/river.jpg) |
| ![A red gate in the snow](docs/pictures/temple.jpg) | Fourteen places, eleven bosses, seven weapons, towers to climb, prisoners to free and chests to open. |

Everything you see is a printable character in JetBrains Mono, laid over real 3D models with real light and shadow. There are no image, video or sound files in the game: models, textures, music and effects are all made in code. It runs offline once loaded.

## Play

**[Play it in the browser](https://faiaz00.github.io/the-last-beacon/)**, on a computer with a keyboard and WebGL2. Nothing to install.

To run it yourself you need [Node](https://nodejs.org) 22.12 or newer and a browser with WebGL2.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

| | |
|---|---|
| Move, run, jump | `W A S D`, `Shift`, `Space` |
| Look | mouse or arrow keys |
| Attack, heavy attack | left mouse or `J`, `F` |
| Block, parry | hold or tap right mouse or `K` |
| Dash | `Q` |
| Climb, take, speak | `E` |

An enemy with a yellow star can be parried. One with a red star can only be dodged. The rest is under `Esc`, how to play. A gamepad works too.

## The workshop

```bash
npm run studio
```

This opens the workshop at http://localhost:5180: what is being built, which of the seven playtesters is where on the island, and every bug they have found and closed.

## Work on it

`npm test` runs the checks and `npm run build` makes the finished game. Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/pages.yml`; if a test or the build fails, the version online stays as it was. What is done and what comes next is in [docs/PROGRESS.md](docs/PROGRESS.md).
