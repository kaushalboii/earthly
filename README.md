# Earthly

**A real-time, eye-accurate infinite 24-hour WebGPU countryside horizon — featuring Mizu (*The Blue Eye Samurai*), synced by default to your real local morning, midday, evening sunset, and moonlit night — with zero on-screen buttons and pure shortcut control.**

Everything compiles cleanly into **one standalone `index.html` file** (`~618 kB`, `~435 kB` gzipped) with no external server dependencies, procedural Web Audio wind & Hirajoshi chimes, GPU-snapped infinite mountain terrain, toroidal meadow grass, and an embedded inline SVG favicon.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Earthly golden evening sunset with Mizu over windswept mountain meadow](.github/screenshots/evening-sunset.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches directly with **your local real-world time of day** and **no buttons or menus**. Press `H` anytime for the HUD & shortcut legend, `C` to cycle cameras, `T` to toggle between Real-Time Clock and 24h Timelapse, and `W A S D` / Arrow keys to roam infinitely in any direction.

| | |
|---|---|
| ![Morning daylight across the misty hills](.github/screenshots/morning.jpg) | ![Midday clear daylight with green hills and endless grass](.github/screenshots/midday.jpg) |
| ![Golden evening sunset lighting the windswept meadow](.github/screenshots/evening-sunset.jpg) | ![Starry night sky with cratered full moon and cool moonlight](.github/screenshots/night-moon.jpg) |
| ![Mizu profile with woven bamboo Kasa hat, indigo cloak, and katana](.github/screenshots/mizu-profile.jpg) | ![Third-person follow view roaming infinitely across valley grass](.github/screenshots/roam-valley.jpg) |

## What's in the scene

- **Mizu (*The Blue Eye Samurai*) Character Sculpt:** Vertex-colored 3D sculpt with woven Kasa hat, glasses, indigo haori cloak with flowing cloth sway, boots, and hip-carried katana. Moves only when you walk her (`WASD` / Arrows).
- **Truly Infinite Roaming & Mountain Topography:** Both the ground terrain (`TERRAIN_STEP = 2.6`) and the meadow grass grid warp seamlessly on the GPU around Mizu (`world.js` + `shaders.js`), so you can walk endlessly over meadows, valleys, and alpine mountain slopes without hitting any boundary or floating seam.
- **Real-Time 24-Hour Climate Cycle (`new Date()`):** Syncs by default to your real local clock across 7 atmospheric keyframes (`Midnight`, `Misty Amber Dawn`, `Warm Crisp Morning`, `Bright Azure Midday`, `Golden Afternoon Breeze`, `Dramatic Sunset`, and `Blue Hour Twilight`). Press `T` anytime to toggle an accelerated 24h timelapse or `[` / `]` to scrub hours manually.
- **Natural Eye-Accurate Outdoor Rendering:** Rayleigh atmospheric gradient skies, drifting cumulus/cirrus clouds (`cloudCov` density shifts), physically proportioned Sun & cratered Full Moon discs, slope-textured forested & rocky mountain ridges, ambient occlusion at grass roots, sunlit subsurface blade translucency, and HDR AgX post-processing with `4x` MSAA.
- **Sculpted Japanese *Moyogi* Bonsai Pine:** Continuous Catmull-Rom spline bark, flared *Nebari* roots, staggered *Niwaki* branch tiers, and swaying pine needle clusters.

## Controls (No UI Buttons)

| Shortcut | Action |
|---|---|
| `W` `A` `S` `D` / `Arrows` | Walk Mizu (`Shift` to sprint) across infinite terrain |
| `C` (or `1` – `6`) | Cycle 6 cinematic Camera Angles (`Epic Horizon`, `Samurai Follow`, `Blade & Hat Profile`, `Meadow Worm's-Eye`, `Bonsai Sanctuary`, `Skyline Overlook`) |
| `Mouse` / `Scroll` | Orbit camera look around Mizu / zoom distance |
| `T` | Toggle **Real-Time Clock** vs. **24h Timelapse** |
| `Space` | Pause / resume timelapse |
| `[` / `]` | Scrub hours backward / forward manually |
| `7` / `8` / `9` / `0` | Jump to Dawn (`05:45`), Midday (`12:30`), Sunset (`18:15`), Night (`23:00`) |
| `F` | Toggle Character Walk vs. Free-Fly exploration (`E` / `Q` vertical) |
| `P` | Cycle Graphics Quality (`Low` / `Med` / `High`) |
| `M` | Toggle live Web Audio wind & Hirajoshi soundscape |
| `R` | Reset position & default framing |
| `H` | Toggle minimalist HUD (clock, phase, Real-Time/24h status, camera angle, FPS/GPU, shortcuts) |

## Make it your own

The readable source code lives in [`source`](source):

```bash
cd source
npm install
npm run build            # writes single-file ../index.html
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: 7-keyframe 24h Rayleigh sky, clouds, Sun/Moon/stars, GPU terrain height/normal, Mizu vertex/cloak animation, AO/SSS grass, birds, embers & AgX bloom |
| [`source/src/mizu.js`](source/src/mizu.js) | QEM-decimated, zlib-packed vertex-colored Mizu sculpt decoded via `DecompressionStream` |
| [`source/src/world.js`](source/src/world.js) | Infinite camera-snapped terrain index grid, toroidal grass tiles, *Moyogi* bonsai pine, birds & particles |
| [`source/src/math.js`](source/src/math.js) | Infinite FBM/ridged mountain heightfield (`terrainY` / `terrainN`) and 36-byte `MeshBuilder` |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + HDR bloom), real-time clock sync & `T` toggle, chord-cleared chase/orbit camera (`C`), shortcut-only controls |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Inline SVG favicon, full-bleed viewport, transient loading bar, toggleable HUD (`#i`) |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Releases

Every version and every push to `main` is archived on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached:

| Release | Edition |
|---|---|
| `v4.4.0` | **Mizu & Infinite Horizon Roaming** — integrated QEM-decimated Mizu (*The Blue Eye Samurai*) 3D sculpt, infinite GPU-snapped mountain terrain & toroidal meadow grass without walking boundaries, chord-cleared chase camera, and 7-keyframe real-time climate progression |
| `v4.3.0` | **Real-Time Clock, Favicon & Natural Outdoor Rendering** — live local clock default, inline SVG favicon, Rayleigh sky/clouds, natural Sun/Moon scale & PBR mountain/grass/Ronin lighting |
| `v4.2.0` | **24-Hour Living Horizon** — 24h palette cycle, button-free shortcuts, `C` camera angle switcher, manual Ronin control, aligned Kasa cap & *Moyogi* bonsai pine |
| `v4.1.0` | **Crimson Sun Ronin** — natural mountain crags, Catmull-Rom bonsai branches, organic grass droop & auto-release workflow |
| `v4.0.0` | **Crimson Sun Ronin** — initial blood-crimson dusk ridge, striated sun, bonsai pine & walking Ronin |
| `v3.0.0` | **Galaxy Explorer + Eden Horizon** — adds the playable planetary meadow surface view |
| `v2.0.0` | **Full 3D Galaxy Explorer** — first-person WebGPU galaxy with 8 star systems |
| `v1.0.0` | **Under the Event Horizon** — prairie farmhouse, violet meadow & event horizon halo |

## Credits & License

- **Character Model:** This work is based on "Mizu - The blue eye samurai" (https://sketchfab.com/3d-models/mizu-the-blue-eye-samurai-8bae2e07c27d44b398013ffe246b2f3d) by jpcardoso1283 (https://sketchfab.com/jpcardoso1283) licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)
- **Source Code:** [MIT](LICENSE)
