# Earthly — Full Galaxy Explorer

**A real-time, first-person 3D spiral galaxy & planetary system explorer rendered with WebGPU.**

Fly seamlessly in first person from an overview of a **220,000-star volumetric spiral galaxy** straight down into **8 distinct star systems**—passing through dark dust lanes and emission nebulae to orbit ray-traced supermassive black holes, ringed gas giants, living ocean worlds, volcanic lava planets, and millisecond pulsars.

Everything is generated procedurally by code: no texture images, no 3D model files, and no audio files. The entire engine fits in **one ~84 KB HTML file**, and includes an optional **Eden Horizon (`9`)** planetary surface exploration mode.

**▶ Live Demo: [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)**

![Full 4-arm volumetric spiral galaxy rendered in WebGPU](.github/screenshots/galaxy-overview.jpg)

## Two Modes: Full Galaxy (`1`–`8`) & Eden Horizon (`9`)

Fly manually with `W A S D` + mouse look, press **`N`** / **`B`** (or **`1`–`8`**) to warp smoothly from one star system to the next, or press **`9`** (or click **Eden Horizon (9)** in the menu) to explore the rolling prairie surface beneath cumulus horizon clouds and a colossal crescent planet:

| | |
|---|---|
| ![Eden Horizon Planetary Surface](.github/screenshots/eden-horizon.jpg) **9 · Eden Horizon (Surface Option)** — Rolling sunlit green prairie, volumetric cumulus horizon clouds, and colossal crescent planet | ![Sagittarius Core Supermassive Black Hole](.github/screenshots/sagittarius-core.jpg) **1 · Sagittarius Core** — Supermassive black hole with relativistic Doppler accretion disk, photon ring, and S-stars |
| ![Carina Nursery](.github/screenshots/carina-nursery.jpg) **2 · Carina Nursery** — Binary O-type blue giants inside ionized emission nebula pillars | ![Aurelia Prime Ringed Gas Giant](.github/screenshots/aurelia-rings.jpg) **3 · Aurelia Prime** — Banded gas giant with Cassini-division rings, mutual ring shadows, and icy moons |
| ![Gaia-9 Haven Terran World](.github/screenshots/gaia-terran.jpg) **4 · Gaia-9 Haven** — Terran ocean world with continents, swirling cloud shadows, Rayleigh sky, and city lights | ![Pyros Binary Magma World](.github/screenshots/pyros-lava.jpg) **5 · Pyros Binary** — Tidally locked volcanic world with glowing tectonic magma rivers under twin suns |
| ![Vela Pulsar](.github/screenshots/vela-pulsar.jpg) **6 · Vela Pulsar** — Spinning magnetized neutron star with volumetric twin synchrotron jets | ![Borealis Rim Ice World](.github/screenshots/borealis-ice.jpg) **7 · Borealis Rim** — Fractured cryogenic ice exoplanet with rings on the outer spiral arm |

## Try it

1. Open **[kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/)** in desktop **Chrome** or **Edge** (WebGPU required), **or** download [`index.html`](index.html) and open it directly from disk.
2. Click **Launch Flight** to enter first-person flight.

## Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Fly forward / backward / strafe |
| Mouse | Look around (click canvas to capture pointer) |
| `Space` / `E`, `C` / `Q` | Ascend / descend |
| `Mouse Wheel` | Continuously scale speed from planetary orbit to galactic warp |
| `Shift` | Warp boost |
| `N` / `B` | Smoothly warp to Next / Previous star system one by one |
| `1` – `8` / `9` | Warp to any Galaxy system (`1`–`8`) or switch to **Eden Horizon** surface (`9`) |
| `P` | Live **Optics & Galaxy** sliders (Exposure, Bloom, Nebula & Dust, Star Brightness, Speed) |
| `H` | Performance HUD (FPS, GPU frame time via `timestamp-query`, resolution, `ly/s`) |
| `M` | Procedural soundscape on / off |
| `Esc` | Menu |

## How it works

- **Multi-Scale Float64 Navigation:** Camera position is tracked in double precision (`Float64Array`) across the entire 100,000 ly galaxy and converted to camera-relative coordinates on the CPU before upload—eliminating floating-point jitter whether viewing the whole galaxy or skimming a planet's clouds.
- **3D Volumetric Spiral Galaxy + 220k Stars (`W_GALAXY`, `W_STARS`):** Raymarches a 4-arm logarithmic spiral density field with golden bulge light, rose H-II emission knots, and dark absorbing dust lanes, layered with `220,000` blackbody-colored instanced stars (`2,600 K`–`28,000 K`) attenuated by intervening galactic dust.
- **Zero-Polygon Ray-Traced Worlds (`W_SYSTEM`):** Every star, planet, moon, ring plane, black hole, and pulsar jet is evaluated analytically per pixel in WGSL—giving infinitely smooth horizons, ray-traced ring-on-planet and planet-on-ring shadows, Rayleigh/Mie atmospheric scattering, and 72-step Schwarzschild black-hole lensing.
- **HDR Post & Procedural Audio:** Renders to `rgba16float`, runs a 5-level Karis-averaged bloom pyramid, AgX tone mapping, and dithering (`W_POST`), paired with a sample-free Web Audio cosmic drone and speed-reactive warp synth ([`src/audio.js`](src/audio.js)).

## Build from source

```bash
npm install
npm run build            # minified single-file index.html (~74 kB)
npm run build:readable   # unminified index.html for debugging
npm start                # local dev server at http://localhost:8080/
```

## License

[MIT](LICENSE)
