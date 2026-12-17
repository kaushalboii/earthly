# Earthly

**A real-time, eye-accurate infinite 24-hour WebGPU countryside meadow — synced by default to your real local morning, midday, evening sunset, and moonlit night — with rippling botanical grass waves, carved mossy granite lantern glow, and frosted-glass controls.**

Everything is made by code: zero external textures, zero external 3D models, procedural Web Audio wind & Hirajoshi chimes, 3D raymarched volumetric cumulus clouds, clump-structured `Woolgathering`-grade meadow grass & wild daisies that part beneath your steps and cursor, GPU-snapped infinite mountain terrain, depth-of-field bokeh, 5-level Karis bloom, AgX tone mapping, and an embedded inline SVG favicon. The entire living world compiles into **one standalone ~103 kB HTML file** (`~34 kB` gzipped).

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Earthly golden evening sunset over windswept mountain meadow](.github/screenshots/evening-sunset.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches directly with **your local real-world time of day**, a gentle serif whisper hint, and **frosted-glass icon pills** in the bottom-right corner (`Camera`, `Real-Time / 24h`, `Telemetry HUD`, `Sound`, plus `Gyro` on mobile). Sweep your pointer across the meadow to stir the grass, drag to look, or use `WASD` / Arrow keys to walk infinitely in any direction.

## Gallery

| | |
|---|---|
| ![Morning daylight across the misty hills](.github/screenshots/morning.jpg) | ![Midday clear daylight with green hills and endless grass](.github/screenshots/midday.jpg) |
| ![Golden evening sunset lighting the windswept meadow](.github/screenshots/evening-sunset.jpg) | ![Starry night sky with cratered full moon and cool moonlight](.github/screenshots/night-moon.jpg) |

![Roaming endlessly across green mountain valleys and alpine ridges](.github/screenshots/roam-valley.jpg)

## What's in the scene

- **Mossy Granite *Tōrō* Sanctuary & *Moyogi* Bonsai (`buildSanctuary` / `buildProps`):** Perched beside the continuous Catmull-Rom sculpted *Moyogi* bonsai pine sits an authentic carved Japanese granite stone lantern (*Tōrō*) flanked by moss-draped river boulders. From dusk through midnight, warm flickering candlelight kindles inside the *hibukuro* firebox, casting golden point-light radiance onto the surrounding stone, bonsai bark, wildflowers, and grass blades.
- **`Woolgathering`-Grade Botanical Grass & Interactive Wake (`W_GRASS`):** Over `196,000` clump-structured blades with true organic arch (`pow(t, 1.38)`), curl twist, tip flutter, analytical curved cross-section normals, travelling diagonal wind wave gusts (`gustAt`), root self-shadowing, backlit golden translucency (`toward` + `through`), sunlit specular shimmer, and interactive grass-parting (`u.poke`) as you walk or sweep your cursor across the meadow.
- **Seamless Velvet Meadow Terrain & Wildflower Daisies (`W_SOLID` / `W_DAISY`):** Multi-scale micro-relief normal perturbation, wind-aligned meadow streaks, grazing velvet rim sheen matching the grass palette cleanly into alpine crags, plus `3,200+` white & pink-blush meadow daisies swaying in the breeze.
- **3D Raymarched Volumetric Clouds (`W_SKY`):** Altitude-layered 3D FBM cumulus raymarching with Beer-Lambert sunlight self-shadowing, Henyey-Greenstein forward scattering silver-lining rims, and powder brightness across all 7 diurnal keyframes.
- **Real-Time 24-Hour Climate Cycle (`new Date()`):** Syncs by default to your real local clock across 7 atmospheric keyframes (`Midnight`, `Misty Amber Dawn`, `Warm Crisp Morning`, `Bright Azure Midday`, `Golden Afternoon Breeze`, `Dramatic Sunset`, and `Blue Hour Twilight`). Press `T` or click the clock pill anytime to toggle an accelerated 24h timelapse, or `[` / `]` to scrub hours manually.
- **Cinematic Post-Processing & Depth of Field (`W_POST`):** Dynamic linear-depth golden-angle DoF bokeh focused on the active view, 5-level HDR Karis bloom, subtle cool indigo shadow grading, AgX filmic tone mapping, aspect-corrected vignette, and `4x` MSAA.
- **Unified Frosted-Glass UI:** Shares the clean aesthetic of `Woolgathering` and `SweepDebris` with bottom-right `40px` frosted-glass circular pills, bottom-left monospace telemetry (`H`), serif whisper hint, smooth drag/touch look, and mobile gyro parallax.

## Controls & Floating Pills

| Control / Shortcut | Action |
|---|---|
| `Sweep / Drag` | Stir/part meadow grass with pointer & orbit camera look (double-click for raw pointer lock; `Gyro` pill on mobile) |
| `Scroll` | Adjust camera zoom distance |
| `W` `A` `S` `D` / `Arrows` | Enter first-person Explorer Walk (`Shift` to sprint) across infinite terrain |
| `C` (or Camera pill / `1`–`6`) | Cycle 6 Camera Views (`Sanctuary Horizon`, `Toro Lantern Glow`, `Meadow Wave`, `Bonsai Sanctuary`, `Alpine Overlook`, `Explorer Walk`) |
| `T` (or Clock pill) | Toggle **Real-Time Clock** vs. **24h Timelapse** |
| `Space` / `[` / `]` | Pause/resume or scrub hours manually |
| `7` / `8` / `9` / `0` | Jump to Dawn (`05:45`), Midday (`12:30`), Sunset (`18:15`), Night (`23:00`) |
| `F` | Toggle Free-Fly exploration (`E` / `Q` vertical) |
| `P` | Cycle Graphics Quality (`Low` / `Med` / `High`) |
| `M` (or Speaker pill) | Toggle live Web Audio wind & Hirajoshi soundscape |
| `R` | Reset position & Sanctuary Horizon framing |
| `H` (or Info pill) | Toggle bottom-left telemetry HUD (clock, climate phase, camera angle, FPS/GPU ms, shortcuts) |

## Make it your own

The readable source code lives in [`source`](source):

```bash
cd source
npm install
npm run build            # writes single-file ../index.html (~103 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: 3D raymarched volumetric clouds, 7-keyframe 24h Rayleigh sky, velvet bump terrain, mossy granite sanctuary & flame light, botanical grass waves, pink/white daisies, birds, embers, DoF bokeh, 5-level Karis bloom & AgX |
| [`source/src/world.js`](source/src/world.js) | Infinite camera-snapped terrain grid, carved granite *Tōrō* lantern & mossy boulders (`buildSanctuary`), *Moyogi* bonsai (`buildProps`), clump-structured grass, daisies, birds & motes |
| [`source/src/math.js`](source/src/math.js) | Infinite FBM/ridged mountain heightfield (`terrainY` / `terrainN`) and 32-byte `MeshBuilder` |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + DoF + HDR bloom), real-time clock sync & `T` toggle, frosted-glass floating pills, pointer grass-stirring, drag/gyro/touch look, Explorer Walk & `C` vistas |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape with live mute-state listeners |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Inline SVG sanctuary favicon, full-bleed viewport, frosted-glass pills, whisper hint, bottom-left telemetry |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Branches & Separate Experiences

| Branch | Experience | Release Prefix | Live Demo |
|---|---|---|---|
| `main` | **Earthly** — Infinite 24h WebGPU meadow & granite sanctuary | `v*` | [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/) |
| `woolgathering` | **Woolgathering** — Golden-hour cloud-to-sheep meadow | `woolgathering-v*` | [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/) |
| `sweepdebris` | **SweepDebris** — Low Earth Orbit debris & live satellites | `sweepdebris-v*` | [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/) |

## Releases

Every push to `main`, `woolgathering`, or `sweepdebris` is archived separately on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached.

### Earthly (`main` — `v*`)

| Release | Notes |
|---|---|
| *Pending push (`v4.6.3`)* | **Granite Sanctuary, `Woolgathering` Grass, Volumetric Clouds & Frosted UI** — Replaced Samurai with carved mossy granite *Tōrō* lantern & boulders casting dusk/night candlelight, upgraded grass & terrain to clump-structured `Woolgathering` botanical waves with cursor/footstep parting, added 3D raymarched cumulus clouds, pink/white daisies, DoF bokeh & frosted-glass floating pills |
| [`v4.6.2`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.2) | **Branch-Aware Release Workflow** — Configured branch-scoped auto-releases (`v*`, `woolgathering-v*`, `sweepdebris-v*`) and multi-branch documentation |
| [`v4.6.1`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.1) | **Multi-Branch GitHub Pages Workflow** — Deploys `main` at `/earthly/`, `woolgathering` at `/earthly/woolgathering/`, and `sweepdebris` at `/earthly/sweepdebris/` |
| [`v4.6.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.6.0) | **Crisp Native HiDPI & Natural Horizon** — Eliminated dynamic pixel downscaling blur (`W = DW, H = DH`), added HDR clarity filter & sharper rocky mountain crags |
| [`v4.5.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.5.0) | **Procedural World & Infinite Horizon** — Rebuilt pure procedural world (`~84 kB`) with infinite GPU roaming and real-time 24h climates |
| [`v4.4.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.4.0) | **Infinite Horizon Roaming** — Infinite GPU-snapped mountain terrain & real-time climate progression |
| [`v4.3.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.3.0) | **Real-Time Clock, Favicon & Natural Outdoor Rendering** — Live local clock default, inline SVG favicon, Rayleigh sky/clouds, natural Sun/Moon scale & PBR lighting |
| [`v4.2.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.2.0) | **24-Hour Living Horizon** — 24h palette cycle, `C` camera angle switcher & *Moyogi* bonsai pine |
| [`v4.1.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.1.0) | **Dusk Sanctuary** — Natural mountain crags, Catmull-Rom bonsai branches, organic grass droop & auto-release workflow |
| [`v4.0.0`](https://github.com/kaushalboii/earthly/releases/tag/v4.0.0) | **Horizon v4** — Initial blood-crimson dusk ridge, striated sun & bonsai pine |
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
