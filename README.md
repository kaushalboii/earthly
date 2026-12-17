# Earthly

**A real-time Three.js WebGL2 HDR 24-hour countryside horizon — synced by default to your real local morning, midday, golden sunset, and moonlit night — featuring a 21-bone skeletal-rigged Samurai standing and walking across an exact `Woolgathering`-grade grass meadow.**

Built with **Three.js** (`THREE.SkinnedMesh` + `THREE.Skeleton` + `HalfFloatType` HDR render targets + GLSL 300 es): zero external textures, zero external 3D models, procedural Web Audio wind & Hirajoshi chimes, 3D raymarched volumetric clouds, `150,000` instanced meadow grass blades (`Woolgathering` `gustAt` & `gradeMeadow`), `3,200` multi-petal daisies, 16-tap DoF bokeh, 5-level HDR bloom, ACES tone mapping, and an embedded inline SVG favicon. Everything bundles into **one standalone `~597 kB` HTML file** (`~157 kB` gzipped) that runs in Chrome, Edge, Safari, and Firefox.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Earthly golden evening sunset with lone Samurai over windswept mountain meadow](.github/screenshots/evening-sunset.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in any modern desktop or mobile browser (**WebGL2**), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches directly with **your local real-world time of day**, a fading serif whisper hint, and **frosted-glass icon pills** in the bottom-right corner (`Camera`, `Real-Time / 24h`, `Telemetry HUD`, `Sound`, plus `Gyro` on mobile). Walk the Samurai (`W A S D` / Arrows), sweep your pointer across the meadow to stir the grass, drag to look, or press `C` to cycle cameras.

## Gallery

| | |
|---|---|
| ![Morning daylight across the misty hills](.github/screenshots/morning.jpg) | ![Midday clear daylight with green hills and endless grass](.github/screenshots/midday.jpg) |
| ![Golden evening sunset lighting the windswept meadow](.github/screenshots/evening-sunset.jpg) | ![Starry night sky with cratered full moon and cool moonlight](.github/screenshots/night-moon.jpg) |
| ![Articulated Samurai profile with conical Kasa hat, Obi belt, and katana](.github/screenshots/samurai-profile.jpg) | ![Natural multi-jointed Samurai walking stride across endless grass](.github/screenshots/samurai-walk.jpg) |

## What's in the scene

- **21-Bone Rigged `THREE.SkinnedMesh` Samurai ([`source/src/samurai.js`](source/src/samurai.js)):** True hierarchical `THREE.Bone` + `THREE.Skeleton` GPU skinning (`hips`, `spine`, `chest`, `neck`, `head`, `shoulder`/`upperArm`/`forearm`/`hand` L&R, `thigh`/`shin`/`foot` L&R, and wind-driven `haoriBack`/`haoriTip` cloth bones). Sculpted with a ribbed bamboo *Kasa* straw hat & chin cord (*himo*), *chonmage* hair, tailored indigo *Kosode* + burgundy *Obi* sash, *Sode* shoulder pauldrons & *Kote* forearm bracers, 5-pleated *Hakama* trousers, wrapped *Kyahan* shins & *Waraji* sandals, draped open-front *Haori* coat, and hip-mounted *Daishō* (*Katana* + *Wakizashi*).
- **Exact `Woolgathering` Grass, Meadow Terrain & Daisies ([`source/src/world.js`](source/src/world.js), [`source/src/shaders.js`](source/src/shaders.js)):**
  - **`150,000` instanced grass blades** (`58,000` 5-segment near + `92,000` 2-segment far) using `Woolgathering`'s exact `grassClump` Voronoi cushions, `gustAt` diagonal wind wave fronts, curved cross-section blade normals (`bentN`), `bladePalette` + `gradeMeadow` golden-emerald lighting, backlit translucency glow, and toroidal camera-follow wrapping (`uFocusXZ`) + cursor/footstep grass parting (`uPoke`).
  - **Rolling Velvet Hills & Daisies:** Exact `Woolgathering` valley terrain (`terrainY`) with micro-relief normals + dynamic footprint shadow RT (`uDynShadow`) + `3,200` 3D-stemmed white & pink-blush meadow daisies.
- **3D Raymarched Volumetric Clouds & 24h Real-Time Cycle:** Syncs by default to your real local clock across 7 diurnal keyframes (`Midnight`, `Dawn`, `Morning`, `Midday`, `Golden Hour`, `Sunset`, `Twilight Moonrise`) with volumetric Beer-Lambert + Henyey-Greenstein clouds, stars, cratered full moon, 16-tap bokeh DoF, 5-level HDR bloom, and ACES tone mapping.
- **Unified Frosted-Glass UI:** Shares the clean aesthetic of `Woolgathering` and `SweepDebris` with bottom-right `40px` frosted-glass circular controls, bottom-left monospace telemetry (`H`), serif whisper hint, drag-to-look, and mobile gyro parallax.

## Controls & Floating Pills

| Control / Shortcut | Action |
|---|---|
| `W` `A` `S` `D` / `Arrows` | Walk the rigged Samurai (`Shift` to sprint) across the meadow |
| `Sweep / Drag` | Part grass blades under your cursor & orbit camera look (`Gyro` pill on mobile) |
| `Scroll` | Adjust camera zoom distance |
| `C` (or Camera pill / `1`–`6`) | Cycle 6 Camera Views (`Golden Meadow Horizon`, `Samurai Follow`, `Kasa & Katana Profile`, `Meadow Grass Low`, `Front Warrior Stance`, `Valley Overlook`) |
| `T` (or Clock pill) | Toggle **Real-Time Clock** vs. **24h Timelapse** |
| `Space` / `[` / `]` | Pause/resume or scrub hours manually |
| `7` / `8` / `9` / `0` | Jump to Dawn (`05:45`), Midday (`12:30`), Golden Hour (`16:30`), Night (`23:00`) |
| `F` | Toggle Free-Fly exploration (`E` / `Q` vertical) |
| `P` | Cycle Graphics Quality (`Low` / `Med` / `High`) |
| `M` (or Speaker pill) | Toggle live Web Audio wind & Hirajoshi soundscape |
| `R` | Reset Samurai position & default framing |
| `H` (or Info pill) | Toggle bottom-left telemetry HUD |

## Make it your own

The readable Three.js source code lives in [`source`](source):

```bash
cd source
npm install
npm run build            # bundles Three.js + GLSL into single-file ../index.html (~597 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/samurai.js`](source/src/samurai.js) | 21-bone `THREE.Bone` + `THREE.Skeleton` + `THREE.SkinnedMesh` Samurai mesh, clothing/armor & biomechanical gait/wind rig |
| [`source/src/shaders.js`](source/src/shaders.js) | GLSL 300 es shaders: exact `Woolgathering` grass, terrain, daisies & `gradeMeadow`, 24h sky + 3D volumetric clouds, `USE_SKINNING` Samurai shader, dynamic shadow, DoF bokeh, 5-level bloom & ACES |
| [`source/src/world.js`](source/src/world.js) | `Woolgathering` meadow clump generator (`150k` grass blades), `3,200` daisies, terrain grid & circling birds |
| [`source/src/math.js`](source/src/math.js) | `Woolgathering` rolling valley + alpine horizon (`terrainY`), `grassClump`, and `grassPatch` |
| [`source/src/main.js`](source/src/main.js) | Three.js WebGL2 HDR multi-pass renderer, 24h climate cycle, Samurai controller, frosted-glass floating pills & input |
| [`source/src/audio.js`](source/src/audio.js) | Procedural Web Audio wind & Hirajoshi pentatonic chimes |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Inline SVG Samurai favicon, frosted-glass pills, whisper hint & bottom-left telemetry |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/main.js` + `three` with `esbuild` into `../index.html` |

## Branches & Separate Experiences

| Branch | Experience | Release Prefix | Live Demo |
|---|---|---|---|
| `main` | **Earthly** — Three.js 24h `Woolgathering` meadow & rigged Samurai | `v*` | [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/) |
| `woolgathering` | **Woolgathering** — Golden-hour cloud-to-sheep meadow | `woolgathering-v*` | [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/) |
| `sweepdebris` | **SweepDebris** — Low Earth Orbit debris & live satellites | `sweepdebris-v*` | [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/) |

## Releases

Every push to `main`, `woolgathering`, or `sweepdebris` is archived separately on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached.

### Earthly (`main` — `v*`)

| Release | Notes |
|---|---|
| *Pending push (`v4.6.4`)* | **Three.js 21-Bone Rigged Samurai & Exact `Woolgathering` Grass** — Rebuilt renderer in Three.js WebGL2 HDR, ported `Woolgathering`'s exact meadow terrain, `150,000` clump grass blades, `gustAt` travelling waves, `3,200` daisies, DoF bokeh & ACES pipeline, and replaced the sanctuary with a full 21-bone `THREE.SkinnedMesh` Samurai |
| [`v4.6.3`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.3) | **Volumetric Clouds, Daisies & Frosted-Glass UI** — Added 3D raymarched cumulus clouds, daisies, DoF bokeh & frosted-glass floating pills (`Gyro`, `Camera`, `Time`, `HUD`, `Sound`) |
| [`v4.6.2`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.2) | **Branch-Aware Release Workflow** — Configured branch-scoped auto-releases (`v*`, `woolgathering-v*`, `sweepdebris-v*`) and multi-branch documentation |
| [`v4.6.1`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.1) | **Multi-Branch GitHub Pages Workflow** — Deploys `main` at `/earthly/`, `woolgathering` at `/earthly/woolgathering/`, and `sweepdebris` at `/earthly/sweepdebris/` |
| [`v4.6.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.0) | **Crisp Native HiDPI, Diagonal-Katana Samurai & Natural Locomotion** — Eliminated dynamic pixel downscaling blur (`W = DW, H = DH`), HDR clarity filter & rocky mountain crags |
| [`v4.5.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.5.0) | **Procedural Samurai Rebuild & Infinite Horizon** — Procedural Samurai with infinite GPU roaming and real-time 24h climates |
| [`v4.4.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.4.0) | **Mizu & Infinite Horizon Roaming** — Infinite GPU-snapped mountain terrain & real-time climate progression |
| [`v4.3.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.3.0) | **Real-Time Clock, Favicon & Natural Outdoor Rendering** — Live local clock default, inline SVG favicon, Rayleigh sky/clouds & natural Sun/Moon |
| [`v4.2.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.2.0) | **24-Hour Living Horizon** — 24h palette cycle, `C` camera angle switcher & manual Samurai control |
| [`v4.1.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.1.0) | **Crimson Sun Ronin** — Natural mountain crags, organic grass droop & auto-release workflow |
| [`v4.0.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.0.0) | **Crimson Sun Ronin** — Initial blood-crimson dusk ridge, striated sun & walking Samurai |
| [`v3.0.0`](https://github.com/kaushalboii/earthly/releases/tag/v3.0.0) | **Galaxy Explorer + Eden Horizon** — Added the playable planetary meadow surface view |
| [`v2.0.0`](https://github.com/kaushalboii/earthly/releases/tag/v2.0.0) | **Full 3D Galaxy Explorer** — First-person WebGPU galaxy with 8 star systems |
| [`v1.0.0`](https://github.com/kaushalboii/earthly/releases/tag/v1.0.0) | **Under the Event Horizon** — Prairie farmhouse, violet meadow & event horizon halo |

### Woolgathering (`woolgathering` — `woolgathering-v*`)

| Release | Notes |
|---|---|
| [`woolgathering-v1.1.1`](https://github.com/kaushalboii/earthly/releases/tag/woolgathering-v1.1.1) | **Branch-Aware Release & Docs** — Configured branch-scoped auto-release & Woolgathering README |
| [`woolgathering-v1.1.0`](https://github.com/kaushalboii/earthly/releases/tag/woolgathering-v1.1.0) | **3D Volumetric Clouds, Shell-Fur Sheep, Daisies, DoF & Bloom** — `64³` 3D Perlin-Worley clouds, `sdRoundCone` tear neck, SDF shell-fur sheep, `162,964` grass blades, `3,908` daisies, DoF bokeh, 5-level HDR bloom & ACES |
| [`woolgathering-v1.0.0`](https://github.com/kaushalboii/earthly/releases/tag/woolgathering-v1.0.0) | **Golden-Hour Cloud-to-Sheep Meadow** — Initial standalone WebGL2 cloud-pulling, condensation, flock AI, petting hearts, inflate-to-pop & procedural audio |

### SweepDebris (`sweepdebris` — `sweepdebris-v*`)

| Release | Notes |
|---|---|
| [`sweepdebris-v1.2.2`](https://github.com/kaushalboii/earthly/releases/tag/sweepdebris-v1.2.2) | **Cleaner Space View** — Removed orbital trajectory lines for an unobstructed Low Earth Orbit view |
| [`sweepdebris-v1.2.1`](https://github.com/kaushalboii/earthly/releases/tag/sweepdebris-v1.2.1) | **Branch-Aware Release & Docs** — Configured branch-scoped auto-release & SweepDebris README |
| [`sweepdebris-v1.2.0`](https://github.com/kaushalboii/earthly/releases/tag/sweepdebris-v1.2.0) | **Photorealistic Earth & Live Satellites** — 3D Perlin-Worley cyclones, coastlines, turquoise coastal shelves, ocean sunglint, ISS/JWST/Starlink constellations & hover telemetry |
| [`sweepdebris-v1.1.0`](https://github.com/kaushalboii/earthly/releases/tag/sweepdebris-v1.1.0) | **Live Mechanical Spacecraft Repair** — Replaced progress circle with spot-welding sparks, unbolting stubs & 4 unique unfolding hero restorations |
| [`sweepdebris-v1.0.0`](https://github.com/kaushalboii/earthly/releases/tag/sweepdebris-v1.0.0) | **Orbital WebGL2 HDR Experience** — Ray-traced Earth, Rayleigh limb, aurora, atmospheric re-entry plasma wakes, DoF, 5-level bloom & ACES |

## License

[MIT](LICENSE)
