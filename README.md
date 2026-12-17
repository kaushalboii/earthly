# SweepDebris (`sweepdebris` Branch)

**Low Earth Orbit. De-orbit space junk into shooting stars, or hold to fix & bring spacecraft back to life.**

**▶ Live Demo: [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/)**

Built as a standalone single-file WebGL2 + GLSL 300 es HDR interactive experience (`~103 kB`, `~30 kB` gzipped) with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Branches in This Repository

| Branch | Experience | Live Demo |
|---|---|---|
| `main` | **Earthly** — Infinite 24h WebGPU Samurai horizon | [kaushalboii.github.io/earthly](https://kaushalboii.github.io/earthly/) |
| `woolgathering` | **Woolgathering** — Golden-hour cloud-to-sheep meadow | [kaushalboii.github.io/earthly/woolgathering](https://kaushalboii.github.io/earthly/woolgathering/) |
| `sweepdebris` | **SweepDebris** — Low Earth Orbit debris & live satellites | [kaushalboii.github.io/earthly/sweepdebris](https://kaushalboii.github.io/earthly/sweepdebris/) |

## Interactions

- **Pull to De-orbit:** Click and drag any broken satellite, rocket stage, or debris shard downward into Earth's atmospheric limb to watch it heat up, leave a volumetric plasma wake, and burn up as a shooting star.
- **Hold to Fix & Bring Back to Life:** Press and hold steadily on any broken spacecraft to fire spot-welding sparks, stabilize its gyroscopes, unbolt damaged scrap, and unfold its unique operational subsystems back to life:
  - **Geosync Relay Satellite:** Twin symmetrical solar wings, parabolic dish, and pulsing cyan/amber navigation beacons.
  - **Orbital Ion Tug:** Extended docking collar, 4 radial thermal radiators, lit cabin portholes, and a continuous sapphire ion thruster plume.
  - **JWST-Class Space Telescope:** Diamond sunshield layers, 7-segment golden hexagonal mirror, and deployed secondary mirror tripod boom.
  - **ISS-Class Research Station:** Docked crossing lab module, unfolded copper thermal arrays, and lit amber cupola dome.
  - **Starlink-Class Optical Node:** Standing cobalt solar sail and dual cyan laser crosslink beacons.
- **Micro-Debris Ion Sweep:** Sweep your pointer across the thin sunlit micro-glint ring for harmonic sparkles.
- **Parallax & Sound (`M`):** Move your pointer (or toggle **Gyro** on mobile), hover any craft for live altitude/status telemetry, and click the bottom-right speaker pill or press `M` to toggle procedural orbital sound.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```

## Releases (`sweepdebris`)

Every push to `sweepdebris` is archived separately on **[GitHub Releases](https://github.com/kaushalboii/earthly/releases)** under `sweepdebris-v*`:

| Release | Edition |
|---|---|
| `sweepdebris-v1.2.0` | **Photorealistic Earth, Real-World Satellite Constellations & Orbital Arcs** — Fixed 3D Perlin-Worley cloud coverage (`~45%` cyclone swirls + cast shadows), domain-warped coastlines, turquoise coastal shelves, ocean sunglint, night airglow, ISS/JWST/Starlink live fleet, curved Keplerian orbit paths, whisper hover telemetry, and removed idle particle clutter |
| `sweepdebris-v1.1.0` | **Articulated Live Mechanical Repair & Clearer Earth** — Replaced circle progress loader with physical spot-welding sparks, unbolting damaged stubs, and 4 unique unfolding hero restorations + sapphire ion tug plume |
| `sweepdebris-v1.0.0` | **Orbital WebGL2 HDR Experience** — Initial ray-traced Earth, Rayleigh limb, aurora, magnetic tether, atmospheric re-entry plasma wakes, DoF bokeh, 5-level bloom, ACES tone mapping, and procedural orbital audio |
