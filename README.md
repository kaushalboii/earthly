# SweepDebris (Earthly Branch)

**Low Earth Orbit. Pull orbital debris into the atmosphere and watch it burn up into shooting stars.**

Built as a standalone single-file WebGL2 + GLSL 300 es HDR interactive experience with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Interactions

- **Tether & De-orbit:** Click and drag any defunct satellite, spent rocket stage, or solar wing downward into Earth's glowing atmospheric limb. Watch it heat up, leave a volumetric plasma wake, and burn up as a shooting star.
- **Unfurl Drag Sail:** Press and hold steadily on an orbital object to bloom an origami gold Kapton drag sail that spirals it into the atmosphere automatically.
- **Micro-Debris Ion Sweep:** Move your pointer/finger across the shimmering ring of micro-fragments to sweep them downward in sparkles.
- **Parallax & Sound (`M`):** Move your pointer (or toggle **Gyro** on mobile) to shift the orbital view, and click the bottom-right speaker pill or press `M` to toggle procedural orbital resonance, ambient pads, and re-entry SFX.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```
