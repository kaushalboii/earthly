# Earthly

**A real-time, eye-accurate 24-hour WebGPU countryside horizon — synced by default to your real local morning, midday, evening sunset, and moonlit night — with zero on-screen buttons and pure shortcut control.**

Everything is made by code: no external textures, no 3D models, no sound files, and an embedded inline SVG favicon. The entire living world compiles into **one ~80 KB HTML file**.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Earthly golden evening sunset over windswept mountain meadow](.github/screenshots/evening-sunset.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Launches directly with **your local real-world time of day** and **no buttons or menus**. Press `H` anytime for the HUD & shortcut legend, `C` to cycle cameras, `T` to toggle between Real-Time Clock and 24h Timelapse, and `W A S D` / Arrow keys to walk the Ronin yourself.

| | |
|---|---|
| ![Morning daylight across the misty hills](.github/screenshots/morning.jpg) | ![Midday clear daylight with cumulus clouds and emerald grass](.github/screenshots/midday.jpg) |
| ![Golden evening sunset lighting the windswept meadow](.github/screenshots/evening-sunset.jpg) | ![Starry night sky with cratered full moon and cool moonlight](.github/screenshots/night-moon.jpg) |
| ![Live afternoon real-world wall-clock capture](.github/screenshots/live-clock.jpg) | ![Sculpted Moyogi Japanese bonsai pine and sunny grass](.github/screenshots/bonsai-day.jpg) |

## What's in the scene

- **Synced to Real-World Clock (`new Date()`):** Opens naturally in your actual local time of day — crisp morning light, sunny midday, warm afternoon, golden-crimson sunset, or starry moonlit night — and tracks real wall-clock time automatically (`T` toggles a ~85s accelerated 24h timelapse anytime).
- **Natural Eye-Accurate Outdoor Rendering:** Rayleigh atmospheric gradient skies, multi-octave drifting cumulus/cirrus clouds, physically proportioned Sun & cratered Full Moon discs, slope-textured forested & rocky mountain topography, ambient occlusion at grass roots, sunlit subsurface blade translucency, and PBR weave/fabric/bark lighting.
- **Player-Controlled Samurai / Ronin:** Symmetrically aligned woven bamboo Kasa hat with finial knob, draped kimono torso with hanging sleeves (`Sode`), pleated hakama, and balanced Daisho blades (`Katana` + `Wakizashi`). Moves only when you walk him (`WASD` / Arrows).
- **Sculpted Japanese *Moyogi* Bonsai Pine:** Continuous spline-tubed serpentine bark, flared *Nebari* roots, staggered horizontal *Niwaki* branch tiers, and dense layered pine needle clusters swaying organically in the wind.
- **205,000+ Curved Grass Blades & Plumes:** Tapered blades (`8` rows near, `4` rows far) and Susuki seed plumes swaying in gusting wind waves with `4x` MSAA and HDR AgX post-processing.

## Controls (No UI Buttons)

| Shortcut | Action |
|---|---|
| `W` `A` `S` `D` / `Arrows` | Walk the Ronin (`Shift` to sprint) |
| `C` (or `1` – `6`) | Cycle 6 cinematic Camera Angles (`Epic Horizon`, `Samurai Follow`, `Blade & Hat Profile`, `Meadow Worm's-Eye`, `Bonsai Sanctuary`, `Skyline Overlook`) |
| `Mouse` / `Scroll` | Orbit camera look around Ronin / zoom distance |
| `T` | Toggle **Real-Time Clock** vs. **24h Timelapse** |
| `Space` | Pause / resume timelapse |
| `[` / `]` | Scrub hours backward / forward manually |
| `7` / `8` / `9` / `0` | Jump to Dawn (`05:45`), Midday (`12:30`), Sunset (`18:15`), Night (`23:00`) |
| `F` | Toggle Character Walk vs. Free-Fly exploration (`E` / `Q` vertical) |
| `P` | Cycle Graphics Quality (`Low` / `Med` / `High`) |
| `M` | Toggle live Web Audio wind & Hirajoshi soundscape |
| `R` | Reset Ronin position & default framing |
| `H` | Toggle minimalist HUD (clock, phase, Real-Time/24h status, camera angle, FPS/GPU, shortcuts) |

## Make it your own

The readable source code lives in [`source`](source):

```bash
cd source
npm install
npm run build            # writes minified ../index.html (~80 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: eye-accurate 24h Rayleigh sky, clouds, Sun/Moon/stars, slope-lit mountain relief, PBR cloth/bamboo/bark & AO/SSS grass, particles, bloom & AgX composite |
| [`source/src/world.js`](source/src/world.js) | Terrain mesh, symmetrical Ronin (`buildRonin`), *Moyogi* bonsai (`buildProps`), meadow grass, birds & particles |
| [`source/src/math.js`](source/src/math.js) | Noise, mountain heightfield, and `MeshBuilder` (`lathe` ribs, `limb`, `tube`, `cloudPad`) |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + HDR bloom), real-time local clock sync & `T` timelapse toggle, manual Ronin controller, `C` camera cycle, button-free shortcuts |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Inline SVG favicon, full-bleed viewport, transient loading bar, toggleable HUD (`#i`) |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Releases

Every version and every push to `main` is archived on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached:

| Release | Edition |
|---|---|
| `v4.3.0` | **Real-Time Clock, Favicon & Natural Outdoor Rendering** — live local clock default, inline SVG favicon, Rayleigh sky/clouds, natural Sun/Moon scale & PBR mountain/grass/Ronin lighting |
| `v4.2.0` | **24-Hour Living Horizon** — 24h palette cycle, button-free shortcuts, `C` camera angle switcher, manual Ronin control, aligned Kasa cap & *Moyogi* bonsai pine |
| `v4.1.0` | **Crimson Sun Ronin** — natural mountain crags, Catmull-Rom bonsai branches, organic grass droop & auto-release workflow |
| `v4.0.0` | **Crimson Sun Ronin** — initial blood-crimson dusk ridge, striated sun, bonsai pine & walking Ronin |
| `v3.0.0` | **Galaxy Explorer + Eden Horizon** — adds the playable planetary meadow surface view |
| `v2.0.0` | **Full 3D Galaxy Explorer** — first-person WebGPU galaxy with 8 star systems |
| `v1.0.0` | **Under the Event Horizon** — prairie farmhouse, violet meadow & event horizon halo |

## License

[MIT](LICENSE)
