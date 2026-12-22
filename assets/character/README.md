# Main character asset

Put a professionally modelled, rigged character here and list the files in `character.json`.
The game loads it in place of the built-in stand-in; controls, camera and collision are unchanged.

Supported: `.glb` / `.gltf` (preferred) and Mixamo `.fbx`.

```json
{
  "model": "player.glb",
  "animations": { "idle": "Idle.fbx", "walk": "Walking.fbx", "run": "Running.fbx", "sit": "Sitting Idle.fbx" },
  "height": 1.8,
  "rotateY": 0
}
```

- If the model file already contains clips named idle / walk / run / sit, leave `animations` empty.
- Animations must use the same skeleton as the model (true for any Mixamo download of the same character).
- Mixamo: download walk/run with **In Place** ticked, "Without Skin" for the animation-only files.
- `height` is the character's standing height in metres; `rotateY` (degrees) fixes a model that faces the wrong way.
- `walkSpeed` / `runSpeed` (m/s) are the speeds the source clips were animated at — tweak if the feet slide.
