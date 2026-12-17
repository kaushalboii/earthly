# Woolgathering (Earthly Branch)

**A golden-hour meadow. Pull a piece off a cloud and it condenses into a sheep.**

Built as a standalone single-file WebGL2 + GLSL 300 es interactive daydream with zero external textures, zero external 3D models, and 100% procedural Web Audio.

## Interactions

- **Pull a Cloud:** Click or drag downward from any cloud in the golden-hour sky. Pull far enough and release to watch the stretched cloud tuft fall and condense into a fluffy sheep in the meadow. (Release close to the cloud to let it snap softly back.)
- **Pet a Sheep:** Gently move your pointer or finger across any sheep in the grass for happy wiggles, floating hearts, wool rustles, and soft bleats.
- **Inflate & Pop:** Press and hold on a sheep to puff it up like a cloud balloon until it pops back into drifting wisps.
- **Breeze & Parallax:** Move your pointer across the meadow to stir the grass and shift the view; on mobile, toggle the bottom-right **Gyro** button.
- **Sound (`M`):** Click the bottom-right speaker pill or press `M` to mute/unmute the procedural meadow wind, airy pastoral flute, and sheep SFX.

## Build & Run

```bash
cd source
npm run build            # writes standalone ../index.html
npm run build:readable   # writes unminified ../index.html
npm start                # serves ../ at http://localhost:8080/
```
