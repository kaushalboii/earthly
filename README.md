# Earthly

**A real-time, eye-accurate infinite 24-hour WebGPU countryside horizon — synced by default to your real local morning, midday, evening sunset, and moonlit night — with zero on-screen buttons and pure shortcut control.**

Everything is made by code: zero external textures, zero external 3D models, procedural Web Audio wind & Hirajoshi chimes, GPU-snapped infinite mountain terrain, toroidal meadow grass, and an embedded inline SVG favicon. The entire living world compiles into **one standalone ~84 kB HTML file** (`~28 kB` gzipped).

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Earthly golden evening sunset with lone Samurai over windswept mountain meadow](.github/screenshots/evening-sunset.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches directly with **your local real-world time of day** and **no buttons or menus**. Press `H` anytime for the HUD & shortcut legend, `C` to cycle cameras, `T` to toggle between Real-Time Clock and 24h Timelapse, and `W A S D` / Arrow keys to walk infinitely in any direction.

| | |
|---|---|
| ![Morning daylight across the misty hills](.github/screenshots/morning.jpg) | ![Midday clear daylight with green hills and endless grass](.github/screenshots/midday.jpg) |
| ![Golden evening sunset lighting the windswept meadow](.github/screenshots/evening-sunset.jpg) | ![Starry night sky with cratered full moon and cool moonlight](.github/screenshots/night-moon.jpg) |
| ![Articulated Samurai profile with conical Kasa hat, Obi belt, and katana](.github/screenshots/samurai-profile.jpg) | ![Natural multi-jointed Samurai walking stride across endless grass](.github/screenshots/samurai-walk.jpg) |

## What's in the scene

- **Articulated Procedural Samurai (`buildRonin`):** Anatomical human proportions (`1.78 m`) with seated woven-bamboo Kasa hat (`finial` knot & shadowed inner cavity), sculpted head & jawline, tailored shoulder slope, structured indigo kimono with deep burgundy `Obi` sash, mid-thigh haori coat hem, pleated `Hakama` trousers with tied calf wraps (`Kyahan`) and planted `Waraji` sandals, articulated arms with emerging hands, and a single clean hip-slung curved `Katana`. Moves only when you walk him (`WASD` / Arrows).
- **Truly Infinite Roaming & Mountain Topography:** Both the terrain grid (`TERRAIN_STEP = 2.6`) and the meadow grass grid warp seamlessly on the GPU around the player (`world.js` + `shaders.js`), so you can walk endlessly over meadows, valleys, and alpine mountain slopes without hitting any boundary.
- **Real-Time 24-Hour Climate Cycle (`new Date()`):** Syncs by default to your real local clock across 7 atmospheric keyframes (`Midnight`, `Misty Amber Dawn`, `Warm Crisp Morning`, `Bright Azure Midday`, `Golden Afternoon Breeze`, `Dramatic Sunset`, and `Blue Hour Twilight`). Press `T` anytime to toggle an accelerated 24h timelapse or `[` / `]` to scrub hours manually.
- **Natural Eye-Accurate Outdoor Rendering:** Rayleigh atmospheric gradient skies, drifting cumulus/cirrus clouds (`cloudCov` density shifts), physically proportioned Sun & cratered Full Moon discs, slope-textured forested & rocky mountain ridges, ambient occlusion at grass roots, sunlit subsurface blade translucency, and HDR AgX post-processing with `4x` MSAA.
- **Sculpted Japanese *Moyogi* Bonsai Pine:** Continuous Catmull-Rom spline bark, flared *Nebari* roots, staggered *Niwaki* branch tiers, and swaying pine needle clusters.

## Controls (No UI Buttons)

| Shortcut | Action |
|---|---|
| `W` `A` `S` `D` / `Arrows` | Walk the Samurai (`Shift` to sprint) across infinite terrain |
| `C` (or `1` – `6`) | Cycle 6 cinematic Camera Angles (`Epic Horizon`, `Samurai Follow`, `Blade & Hat Profile`, `Meadow Worm's-Eye`, `Bonsai Sanctuary`, `Skyline Overlook`) |
| `Mouse` / `Scroll` | Orbit camera look around Samurai / zoom distance |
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
npm run build            # writes single-file ../index.html (~84 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: 7-keyframe 24h Rayleigh sky, clouds, Sun/Moon/stars, GPU terrain height/normal, Samurai animation & PBR cloth/bamboo/lacquer materials, AO/SSS grass, birds, embers & AgX bloom |
| [`source/src/world.js`](source/src/world.js) | Infinite camera-snapped terrain grid, articulated Samurai (`buildRonin`), *Moyogi* bonsai pine (`buildProps`), toroidal wrapping grass, birds & particles |
| [`source/src/math.js`](source/src/math.js) | Infinite FBM/ridged mountain heightfield (`terrainY` / `terrainN`) and 32-byte `MeshBuilder` |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + HDR bloom), real-time clock sync & `T` toggle, chord-cleared chase/orbit camera (`C`), shortcut-only controls |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Inline SVG favicon, full-bleed viewport, transient loading bar, toggleable HUD (`#i`) |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Branches & Separate Experiences

| Branch | Experience | Release Prefix | Live Demo |
|---|---|---|---|
| `main` | **Earthly** — Infinite 24h WebGPU Samurai horizon | `v*` | [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/) |
| `woolgathering` | **Woolgathering** — Golden-hour cloud-to-sheep meadow | `woolgathering-v*` | [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/) |
| `sweepdebris` | **SweepDebris** — Low Earth Orbit debris & live satellites | `sweepdebris-v*` | [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/) |

## Releases

Every version and every push to `main`, `woolgathering`, or `sweepdebris` is archived separately on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached:

| Release | Edition |
|---|---|
| `v4.6.1` | **Multi-Branch GitHub Pages & Release Workflows** — deploys `main` at `/earthly/`, `woolgathering` at `/earthly/woolgathering/`, and `sweepdebris` at `/earthly/sweepdebris/` with branch-scoped releases |
| `v4.6.0` | **Crisp Native HiDPI, Diagonal-Katana Samurai & Natural Locomotion** — eliminated dynamic pixel downscaling blur (`W = DW, H = DH`), added HDR clarity filter & sharper rocky mountain crags, aligned first-website conical-Kasa & diagonal-katana Samurai silhouette with multi-jointed knee/hip/elbow locomotion |
| `v4.5.0` | **Procedural Samurai Rebuild & Infinite Horizon** — reverted external Mizu model back to pure procedural world (`~84 kB`), rebuilt full anatomical Samurai body while keeping infinite GPU roaming and real-time 24h climates |
| `v4.4.0` | **Mizu & Infinite Horizon Roaming** — Mizu 3D sculpt experiment with infinite GPU-snapped mountain terrain & real-time climate progression |
| `v4.3.0` | **Real-Time Clock, Favicon & Natural Outdoor Rendering** — live local clock default, inline SVG favicon, Rayleigh sky/clouds, natural Sun/Moon scale & PBR mountain/grass/Ronin lighting |
| `v4.2.0` | **24-Hour Living Horizon** — 24h palette cycle, button-free shortcuts, `C` camera angle switcher, manual Ronin control, aligned Kasa cap & *Moyogi* bonsai pine |
| `v4.1.0` | **Crimson Sun Ronin** — natural mountain crags, Catmull-Rom bonsai branches, organic grass droop & auto-release workflow |
| `v4.0.0` | **Crimson Sun Ronin** — initial blood-crimson dusk ridge, striated sun, bonsai pine & walking Ronin |
| `v3.0.0` | **Galaxy Explorer + Eden Horizon** — adds the playable planetary meadow surface view |
| `v2.0.0` | **Full 3D Galaxy Explorer** — first-person WebGPU galaxy with 8 star systems |
| `v1.0.0` | **Under the Event Horizon** — prairie farmhouse, violet meadow & event horizon halo |

## License

[MIT](LICENSE)
