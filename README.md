# Earthly

**A wind-swept crimson dusk ridge with a lone ronin silhouette, colossal striated sun, circling birds, and swaying grass — right in your browser.**

Everything is made by code: no images, no 3D models, no sound files. The whole world fits in **one ~66 KB HTML file**.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Ronin standing in wind-swept grass facing the colossal crimson sun](.github/screenshots/crimson-ronin.jpg)

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Wait briefly while the shaders and meadow build, then click **Enter Scene**.

| | |
|---|---|
| ![Close-up profile of the Ronin Kasa hat and katana](.github/screenshots/katana-profile.jpg) | ![Swaying crimson-rimmed grass beneath the mountain ridge](.github/screenshots/gnarled-pine.jpg) |
| ![Elevated overlook of the crimson grass ridge and mountain](.github/screenshots/valley-overlook.jpg) | ![Main Ronin composition at 1920x1080 with 4x MSAA](.github/screenshots/crimson-ronin.jpg) |

## What's in the scene

- **Colossal Striated Crimson Sun:** Procedural sunset disc with limb darkening and horizontal atmospheric cloud striations behind a mist-veiled volcanic mountain ridge.
- **205,000 Curved Grass Blades:** Multi-segment tapered blades (`8` rows near, `4` rows far) with graceful gravity droop and Susuki plumes swaying in sweeping wind gusts, rendered with `4x` MSAA and smooth crimson edge translucency.
- **Live Walking Ronin:** Smooth lathe Kasa straw hat, wind-fluttering haori cloak, diagonal katana scabbard & tsuba, and striding hakama legs patrolling calmly across the ridge.
- **Living Details:** A gnarled horizontal Japanese bonsai pine swaying in the wind, a flock of 44 animated birds circling across the sun disc, drifting embers, and a sample-free Web Audio soundscape (wind, low drone, and Hirajoshi pentatonic shimmers).

## Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Move across the ridge |
| Mouse | Look around (click canvas to capture) |
| `E` / `Q` | Up / down |
| `Shift` | Sprint |
| `1` – `6` | Jump to preset viewpoints |
| `F` | Toggle Grounded Walk vs. Free-Fly |
| `H` | Performance HUD (FPS, GPU ms via `timestamp-query`, resolution, MSAA) |
| `M` | Sound on / off |
| `Esc` | Menu |

## Make it your own

The readable source code lives in [`source`](source) (mirroring the structure of `abyssal-garden`):

```bash
cd source
npm install
npm run build            # writes minified ../index.html (~66 kB)
npm run build:readable   # writes unminified ../index.html for debugging
npm start                # serves ../ at http://localhost:8080/
```

| File | What's inside |
|---|---|
| [`source/src/shaders.js`](source/src/shaders.js) | WGSL shaders: crimson sky & striated sun, misty mountain, Ronin cloak flutter, grass, birds, embers, bloom & filmic composite |
| [`source/src/world.js`](source/src/world.js) | Terrain/mountain mesh, Ronin & pine tree geometry, 205k cell-culled grass blades, circling birds, embers |
| [`source/src/math.js`](source/src/math.js) | Noise, asymmetric mountain heightfield, and `MeshBuilder` (`lathe` / `limb`) |
| [`source/src/main.js`](source/src/main.js) | WebGPU renderer (`4x` MSAA + HDR bloom), camera, controls, dynamic 60 fps scaler |
| [`source/src/audio.js`](source/src/audio.js) | Sample-free Web Audio wind & Hirajoshi soundscape |
| [`source/src/quality.js`](source/src/quality.js) | Low / Medium / High presets |
| [`source/template.html`](source/template.html) | Loading bar, start menu, and styles |
| [`source/build.mjs`](source/build.mjs) | Bundles `source/src/*` and minifies WGSL/JS/CSS into `../index.html` |

## Releases

Every major version and subsequent push to `main` is archived on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** with its standalone playable `index.html` attached:

| Release | Edition |
|---|---|
| `v4.1.0` | **Crimson Sun Ronin** — natural mountain crags, Catmull-Rom bonsai branches, organic grass droop, curved katana & automatic release workflow |
| `v4.0.0` | **Crimson Sun Ronin** — initial blood-crimson dusk ridge, striated sun, bonsai pine & walking Ronin silhouette |
| `v3.0.0` | **Galaxy Explorer + Eden Horizon** — adds the playable planetary meadow surface view |
| `v2.0.0` | **Full 3D Galaxy Explorer** — first-person WebGPU galaxy with 8 star systems |
| `v1.0.0` | **Under the Event Horizon** — prairie farmhouse, violet meadow & event horizon halo |

## License

[MIT](LICENSE)
