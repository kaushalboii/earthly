# SweepDebris (Earthly Branch)

**Low Earth Orbit. An EVA astronaut navigates across orbit to repair broken satellites live, or drag junk down to burn up into shooting stars.**

Built as a standalone single-file WebGL2 + GLSL 300 es HDR interactive experience with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Interactions

- **Live EVA Astronaut Repair:** The astronaut autonomously patrols orbit with MMU cold-gas thruster puffs, flies to broken satellites, and welds/unfolds their subsystems back to life. Click any broken satellite (or open orbit) to send the astronaut straight there, or fly manually with `WASD` / Arrows + `E`/`Q`.
- **4 Distinct Restored Craft:** Communications Relay Satellite (twin wings + parabolic dish + beacons), Orbital Tug (radiators + portholes + sapphire ion thruster plume), Golden Hexagonal Space Telescope, and Cross-Truss Research Station.
- **Pull to De-orbit:** Drag any broken piece downward into Earth's atmospheric limb to watch it heat up, leave a plasma wake, and burn up as a shooting star.
- **Micro-Debris Ion Sweep:** Sweep your pointer across the glittering micro-shard ring for harmonic sparkles.
- **Parallax & Sound (`M`):** Move your pointer (or toggle **Gyro** on mobile) and click the bottom-right speaker pill or press `M` to toggle procedural orbital sound.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```
