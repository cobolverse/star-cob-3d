# Star Cob 3D

[Star Cob](https://github.com/cobolverse/star-cob), remade in real 3D on [cob3d](https://github.com/cobolverse/cob3d):
a rail shooter whose level is the git history of [cobolverse](https://github.com/cobolverse), where every rule and every
pixel is COBOL, and you can edit any of it while you fly.

**Play it: [cobolverse.github.io/star-cob-3d](https://cobolverse.github.io/star-cob-3d/)**

![COB-1 over the punched-card valley at dusk](docs/card.jpg)

## The game

You fly COB-1 through the organization's newest commits, oldest first. Every enemy is a commit, shaped by what kind of
change it is. Shoot one and it is merged into your history on the left and powers you up. The red ones broke CI: they
power you down until you click them in the history to revert them. Commits that get past you wait on a side branch;
click one to cherry-pick it. Each day of commits has its own sky and opens with a gate that fills your shield, and if you
go down you go on from the last gate you passed. Stars, releases, issues and new repositories from the organization's
public events are on the way too.

At the end, ORIGIN guards main with a shield of 99999, and every hit takes off one. Or open `BOSS` and change one VALUE.

Keys: arrows or WASD to fly, Space, J or Z to fire, Shift to boost, X to brake, P or Esc to pause. A gamepad
works, and on a phone you hold the picture and drag.

## Everything is COBOL

Nothing here is a JavaScript renderer. cob3d's own COBOL lights the scene, and these programs, in `cobol/`, are compiled
by [cobgl](https://github.com/cobolverse/cobgl) as the page loads. The tabs on the right show each one; change a line or
drag a dial and the new program runs on the next frame. Rules run on the CPU, the rest on the GPU.

| Program | What it does |
| --- | --- |
| `PILOT.cbl` | COB-1's speed, shield, hull and guns, and what each kind of merged commit gives you |
| `BOSS.cbl` | ORIGIN: its shield, its guns, how fast it turns |
| `HULL.cob` | Paints every ship by what it is made of, lit by cob3d's GGX `LIGHTING` |
| `CRAFT.cob` | Places every ship, enemy and piece of ORIGIN, one draw per shape, instanced |
| `VALLEY.cob` | The ground: a punched card a mile long, with each commit punched in IBM 029 code, and the hills' contour lines |
| `LAND.cob` | Raises the valley and its hills from value noise, on a grid that gets coarser with distance |
| `SKY.cob` | Banded sun, clouds and stars, with a sky for each day |
| `GLOWS.cob`, `FLARE.cob` | Shots, engine flames, sparks and explosions |
| `BUBBLE.cob` | The shields, which ripple where they are hit |
| `BRIGHT.cob`, `BLUR.cob`, `FINISH.cob` | Bloom, then grading, vignette, scan lines and the glitch when you are hit |

## Run it

It is a static page with no build step:

```sh
python3 -m http.server   # then open http://localhost:8000/
```

`node tools/snapshot.mjs data/level.json` makes a new level from the organization as it is now (a token in `GITHUB_TOKEN`
helps with rate limits).

## Checks

```sh
npm test                                         # every program compiles to GLSL, the rules agree with GnuCOBOL, the game plays to the end
sh site/build.sh _site && node site/check.mjs _site   # plays the site in Chrome, at a desktop size and a phone's
```

`npm test` uses `glslangValidator` and `cobc` when they are installed. `site/check.mjs` needs `playwright-core` and a
Chrome. CI runs it twice: on Linux with SwiftShader, and on Windows with ANGLE's Direct3D 11 backend (WARP), which is what
most Windows GPUs draw WebGL through and the strictest about GLSL.

`vendor/cob3d` is cob3d as it was at the commit named in `vendor/cob3d/VERSION`; changes to the engine go to cob3d first.

## Credits

Code under the MIT license. Fonts: Unbounded, IBM Plex Sans Condensed and IBM Plex Mono, under the SIL Open Font License. The ships,
enemies, music and level are original to this game.
