# SweepDebris (Earthly Branch)

**Low Earth Orbit. De-orbit space junk into shooting stars, or hold to repair & bring spacecraft back to life.**

Built as a standalone single-file WebGL2 + GLSL 300 es HDR interactive experience with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Interactions

- **Pull to De-orbit:** Click and drag any broken satellite, rocket stage, or debris shard downward into Earth's glowing atmospheric limb to watch it heat up, leave a volumetric plasma wake, and burn up as a shooting star.
- **Hold to Restore & Bring Back to Life:** Press and hold steadily on any broken spacecraft to run a nanite repair sweep, stabilize its gyroscopes, and unfold its **unique restoration upgrade** into active orbital operation:
  - **Communications Satellite:** Unfolds symmetrical twin solar wings, secondary relay dish, and pulsing cyan/amber navigation beacons.
  - **Spent Rocket Stage:** Rebuilds into an orbital tug with docking collar, radial radiator fins, lit portholes, and a glowing sapphire ion engine plume.
  - **Torn Solar Wing:** Blooms into a 4-wing golden-cobalt solar collector rosette tracking the sunrise.
  - **Observatory Pod:** Opens optical baffle petals to reveal a golden mirror telescope lens and star-tracker beacons.
- **Micro-Debris Ion Sweep:** Move your pointer/finger across the shimmering ring of micro-fragments to scatter them in sparkles.
- **Parallax & Sound (`M`):** Move your pointer (or toggle **Gyro** on mobile) to shift the orbital view, and click the bottom-right speaker pill or press `M` to toggle procedural space audio.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```
