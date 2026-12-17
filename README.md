# SweepDebris (Earthly Branch)

**Low Earth Orbit. De-orbit space junk into shooting stars, or hold to fix & bring spacecraft back to life.**

Built as a standalone single-file WebGL2 + GLSL 300 es HDR interactive experience with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Interactions

- **Pull to De-orbit:** Click and drag any broken satellite, rocket stage, or debris shard downward into Earth's atmospheric limb to watch it heat up, leave a volumetric plasma wake, and burn up as a shooting star.
- **Hold to Fix & Bring Back to Life:** Press and hold steadily on any broken spacecraft to fire spot-welding sparks, stabilize its gyroscopes, unbolt damaged scrap, and unfold its unique operational subsystems back to life:
  - **Relay Satellite:** Twin symmetrical solar wings, parabolic dish, and pulsing cyan/amber navigation beacons.
  - **Orbital Tug:** Extended docking collar, 4 radial thermal radiators, lit cabin portholes, and a continuous sapphire ion thruster plume.
  - **Golden Hexagonal Space Telescope:** Diamond sunshield layers, 7-segment golden hex mirror, and deployed secondary mirror tripod boom.
  - **Orbital Research Station:** Docked crossing lab module, unfolded copper thermal arrays, and lit amber cupola dome.
- **Micro-Debris Ion Sweep:** Sweep your pointer across the glittering micro-shard ring for harmonic sparkles.
- **Parallax & Sound (`M`):** Move your pointer (or toggle **Gyro** on mobile) and click the bottom-right speaker pill or press `M` to toggle procedural orbital sound.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```
