# Earthly

**A live 24-hour WebGPU samurai horizon — transitioning continuously from amber dawn and coral morning mist to emerald noon, golden-rose sunset, blood-crimson dusk, frosted moonrise, and starry midnight — with zero on-screen buttons and pure shortcut control.**

Everything is made by code: no images, no 3D models, no sound files. The entire living world compiles into **one ~77 KB HTML file**.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Ronin standing in crimson wind-swept grass facing the striated dusk sun](.github/screenshots/crimson-dusk.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches straight into the live 3D scene with **no buttons or menus cluttering the screen**. Press `H` anytime for the HUD & shortcut legend, `C` to cycle cameras, and `W A S D` / Arrow keys to walk the Ronin yourself.

| | |
|---|---|
| ![Amber Dawn horizon over mountain ridge](.github/screenshots/amber-dawn.jpg) | ![Emerald Midday alpine hills and sunlit meadow](.github/screenshots/emerald-noon.jpg) |
| ![Frosted Silver Moonrise with cratered full moon](.github/screenshots/silver-moonrise.jpg) | ![Abyssal Teal Midnight with full moon and stars](.github/screenshots/midnight-moon.jpg) |
| ![Sculpted Moyogi Japanese bonsai pine and sunny grass](.github/screenshots/bonsai-sanctuary.jpg) | ![Blood Crimson Dusk with striated sun](.github/screenshots/crimson-dusk.jpg) |

## What's in the scene

- **Full Live 24-Hour Atmosphere (`~85 s` cycle):** Smoothly interpolates across 7 time-of-day phases (`00:00` Midnight Moon -> `05:30` Amber Dawn -> `08:30` Coral Morning -> `12:30` Emerald Midday -> `16:30` Golden-Rose Sunset -> `18:30` Crimson Dusk -> `20:30` Frosted Moonrise), complete with horizon atmospheric glow, twinkling night stars, drifting solar haze, and a textured lunar crater disc.
- **Player-Controlled Samurai / Ronin:** Symmetrically aligned fluted bamboo Kasa hat with finial knob, draped kimono torso with hanging sleeves (`Sode`), pleated hakama, and diagonal Daisho blades (`Katana` + `Wakizashi`). Moves only when you walk him (`WASD` / Arrows).
- **Sculpted Japanese *Moyogi* Bonsai Pine:** Continuous spline-tubed serpentine trunk, flared *Nebari* roots, staggered horizontal *Niwaki* branch tiers, and dense layered pine needle clusters swaying organically in the wind.
- **205,000+ Curved Grass Blades & Plumes:** Tapered blades (`8` rows near, `4` rows far) and Susuki seed plumes swaying in gusting wind waves with `4x` MSAA and time-adaptive HDR AgX post-processing.
- **Zero-Button Controls (`C` Camera Angles & Shortcuts):** Everything is controlled cleanly from your keyboard and mouse.

## Controls (No UI Buttons)

| Shortcut | Action |
|---|---|
| `W` `A` `S` `D` / `Arrows` | Walk the Ronin (`Shift` to sprint) |
| `C` (or `1` – `6`) | Cycle 6 cinematic Camera Angles (`Epic Horizon`, `Samurai Follow`, `Blade & Hat Profile`, `Meadow Worm's-Eye`, `Bonsai Sanctuary`, `Skyline Overlook`) |
| `Mouse` / `Scroll` | Orbit look around Ronin / zoom distance |
| `Space` | Pause / resume the live 24-hour cycle |
| `[` / `]` | Scrub time backward / forward through 24 hours |
| `7` / `8` / `9` / `0` | Jump to Dawn (`05:30`), Noon (`12:30`), Crimson Dusk (`18:30`), Midnight (`00:00`) |
| `F` | Toggle Character Walk vs. Free-Fly exploration (`E` / `Q` vertical) |
| `P` | Cycle Graphics Quality (`Low` / `Med` / `High`) |
| `M` | Toggle live Web Audio wind & Hirajoshi soundscape |
| `R` | Reset Ronin position & default framing |
| `H` | Toggle minimalist HUD (clock, phase, angle, FPS/GPU, shortcuts) |

## Make it your own

The readable source code lives in [`source`](source):

```bash
cd source
npm install
npm run build            # writes minified ../index.html (~77 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: 7-keyframe 24h palette, sky/sun/moon/stars, misty ridge, Ronin cloth & stride animation, bonsai & 205k grass blades, embers/pollen/fireflies, bloom & AgX composite |
| [`source/src/world.js`](source/src/world.js) | Terrain mesh, symmetrical Ronin (`buildRonin`), *Moyogi* bonsai (`buildProps`), meadow grass, birds & particles |
| [`source/src/math.js`](source/src/math.js) | Noise, mountain heightfield, and `MeshBuilder` (`lathe` ribs, `limb`, `tube`, `cloudPad`) |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + HDR bloom), 24h celestial loop, manual Ronin controller, `C` camera cycle, button-free shortcuts |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Full-bleed viewport, transient loading bar, toggleable HUD (`#i`) |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Releases

Every version and every push to `main` is archived on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached:

| Release | Edition |
|---|---|
| `v4.2.0` | **24-Hour Living Horizon** — full 24h day-night reference cycle, button-free shortcuts, `C` camera angle switcher, manual Ronin control, aligned Kasa cap & *Moyogi* bonsai pine |
| `v4.1.0` | **Crimson Sun Ronin** — natural mountain crags, Catmull-Rom bonsai branches, organic grass droop & auto-release workflow |
| `v4.0.0` | **Crimson Sun Ronin** — initial blood-crimson dusk ridge, striated sun, bonsai pine & walking Ronin |
| `v3.0.0` | **Galaxy Explorer + Eden Horizon** — adds the playable planetary meadow surface view |
| `v2.0.0` | **Full 3D Galaxy Explorer** — first-person WebGPU galaxy with 8 star systems |
| `v1.0.0` | **Under the Event Horizon** — prairie farmhouse, violet meadow & event horizon halo |

## License

[MIT](LICENSE)
