# Woolgathering (`woolgathering` Branch)

**A golden-hour meadow. Pull a piece off a cloud and it condenses into a sheep.**

**▶ Live Demo: [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/)**

Built as a standalone single-file WebGL2 + GLSL 300 es interactive daydream (`~158 kB`, `~45 kB` gzipped) with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Branches in This Repository

| Branch | Experience | Live Demo |
|---|---|---|
| `main` | **Earthly** — Infinite 24h WebGPU Samurai horizon | [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/) |
| `woolgathering` | **Woolgathering** — Golden-hour cloud-to-sheep meadow | [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/) |
| `sweepdebris` | **SweepDebris** — Low Earth Orbit debris & live satellites | [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/) |

## Interactions

- **Pull a Cloud:** Click or drag downward from any volumetric cloud in the golden-hour sky. Pull past the elastic tear threshold and release to watch the stretched cloud tuft fall and condense into a fluffy shell-fur sheep landing softly in the meadow.
- **Pet a Sheep:** Gently move your pointer or finger across any sheep in the grass for happy wiggles, floating 3D hearts, wool rustles, and soft bleats.
- **Inflate & Pop:** Press and hold on a sheep to cross-fade it into a swelling volumetric cloud balloon until it pops into drifting wisps.
- **Breeze & Parallax:** Move your pointer across the meadow to stir the grass and shift the view; on mobile, toggle the bottom-right **Gyro** button.
- **Sound (`M`):** Click the bottom-right speaker pill or press `M` to mute/unmute the procedural meadow wind, distant birdsong, airy flute, and sheep SFX.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```

## Releases (`woolgathering`)

Every push to `woolgathering` is archived separately on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** under `woolgathering-v*`:

| Release | Edition |
|---|---|
| `woolgathering-v1.1.0` | **3D Perlin-Worley Volumetric Clouds, Shell-Fur Sheep, Daisies, DoF & Bloom** — `64³` 3D Perlin-Worley cloud raymarching, `sdRoundCone` elastic tear neck, misty veils, marching-tetrahedra SDF shell-fur sheep with 2-joint legs, `162,964` grass blades, `3,908` meadow daisies, prebaked terrain shadow/AO, dynamic sheep shadows, DoF bokeh, 5-level HDR bloom, ACES, and birdsong audio |
| `woolgathering-v1.0.0` | **Golden-Hour Cloud-to-Sheep Meadow** — Initial standalone WebGL2 cloud-pulling, condensation, flock AI, petting hearts, inflate-to-pop, and procedural wind/flute audio |
