# Open World Explorer

## Run locally

Use Node 22.23 or newer and npm. Run `npm ci` on a fresh checkout,
then `npm run dev` and open the URL printed by Vite in a WebGL 2 browser.

## Juniper Isle (Milestones 3–7)

The default route opens at the southern river. Follow it inland toward the
lake and take the western bank to reach the climb. Head south for the beach.
The island is about 400 metres across on a 512 m square grid. The explorer wades
in rivers and transitions to surface swimming in lakes and offshore. The offshore boundary is solid.

The development server supports named start points for inspection.
Try `/?site=coast`, `/?site=lake`, `/?site=forest`, or `/?site=summit`.
From `/?site=hike`, hold Shift + W to follow the ascent up the ridge.
Use `/?site=alpine` for the upper slope. Production always starts at the river.

The seed and landforms are defined in `src/island/terrain.ts`.
Terrain and physics share an indexed triangle mesh. Trees and rocks use
instanced geometry with static colliders. Ground cover is decorative.

## Terrain materials

The island uses four local 1024 × 1024 PBR sets in `public/terrain`. Each
includes sRGB diffuse color, an OpenGL normal map and linear roughness.
The maps are [CC0 assets from Poly Haven](https://polyhaven.com/license).

| Material | Artist |
| --- | --- |
| [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni |
| [Coast Sand 01](https://polyhaven.com/a/coast_sand_01) | Rob Tuytel |
| [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) | Rob Tuytel |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi and Rico Cilliers |

The terrain shader in `src/island/materials.ts` augments Three.js standard
lighting. It combines height, slope, patch variation, woodland density, trail
coverage and shade under trees. Terrain retains ambient occlusion and
contact shading while the sun and moon cast moving shadows. Rerun the viewpoint tests when upgrading Three.js because
the shader extends built-in material chunks.

## Sky and lighting

A full 24-hour cycle takes 12 minutes of play. The clock starts at 14:00
on reload. H toggles the clock and performance readout. Use `/?hour=17.5`
to begin at 17:30 or `/?hour=0` for midnight. Time keeps advancing.

On the development server, `/?site=coast&hour=17.5` starts near the ocean.
Drag horizontally about 520 pixels to look out to sea at sunset. Try the
same view at hour 3.65 for the moon. `/?cycle=24` accelerates a full cycle
to 24 seconds and `&still` freezes the sky for development captures.

- `atmosphere.ts` computes celestial directions, light colors and haze.
- `Lighting.tsx` moves one local shadow map between sun and moon at zero
  intensity and updates the clock. The motion uses elapsed time with a
  quarter-second cap per frame to limit jumps when a tab resumes.
- `Sky.tsx` samples two moving cloud layers, a procedural star field and
  the moon. The existing water surface shares the sky colors and light direction.
- `scattering.ts` estimates light shafts on terrain and vegetation with
  eight shadow samples over the nearest 22 metres when facing the light
  on the PCF shadow path. Other views retain exponential fog.

Run `npx playwright test tests/atmosphere.spec.ts` to verify the orbit,
capture lighting views, time an accelerated day and check cloud motion.

## Forests and vegetation

Open `/?site=forest` on the development server to walk through the woods.
The fixed inspection views `/?site=aerial` and `/?site=grove` are for screenshots.
Add `&still` to either inspection URL to freeze the wind for comparison.

- `plants.ts` builds the oak, birch, pine, fir, bush, fern and grass meshes.
  The two tree detail levels use the same branch layout.
- `foliage.ts` draws a shared bark and leaf atlas at startup. A vertex
  shader bends foliage using the same time source in the visible and shadow
  passes. Root vertices and solid branches have zero bend.
- `scenery.ts` keeps the original rocks and trees and adds a second seeded
  pass for dense woodland. Distance checks use the nearest edge of each
  instance group's bounding sphere. Trees switch to simplified geometry
  past 34 m and regain detail inside 28 m. The renderer culls grass and flowers
  past 25 m and shrubs and ferns past 55 m.

Run `npx playwright test tests/vegetation.spec.ts` for placement, detail
switching, and fixed-camera wind checks.

## Oceans, rivers and lakes

The same movement keys work on land and in water. Shift increases swimming
speed. Stop moving to tread water. Return to the bank to walk again.
The existing shallow collision bed stays intact. The swim state follows a
depth profile based on distance from the coast and the two lake basins.
Clear water reveals the real terrain and small stones in the shallows.
The camera stays above water. Diving is outside this implementation.

- `waterSurface.ts` builds a surface from wet terrain triangles and derives
  the flow direction, basin weights and optical depth. The masked channels
  follow the curves in `terrain.ts`.
- `waterShader.ts` combines moving waves, flow, foam, transparency, reflected
  scenery and player ripples using the atmosphere clock.
- `Water.tsx` shares one planar reflection between the connected surfaces.
  The target is capped at 800 × 512. The view refreshes on camera movement
  and at most 24 times per second while stationary. Ripples continue every frame.

For playable starts on the development server, open `/?site=lake` and walk
forward or open `/?site=coast` and walk backward. Fixed inspection cameras
are available at `/?site=ocean`, `/?site=swell`, `/?site=stream`,
`/?site=lakeside` and `/?site=shoreline`. Append `&hour=17.5` for sunset.

Run `npx playwright test tests/water.spec.ts` to capture the water views,
exercise entry and exit, and check flow, camera clearance and animation.

## Rowan (Stages 8.1 and 8.2)

The island and movement course share `public/assets/characters/rowan.glb`.
Run `node tools/explorer/build.mjs` from the project root to regenerate
the mesh and its embedded textures. The model faces +Z with the soles at
the origin. Explorer aligns it with the controller and water surface.
The rig uses 49 weighted joints, a Blink morph and seven in-place upper-body
clips. The runtime blends them with procedural gait, terrain-aware leg IK,
facial expressions and swimming kicks. A standalone GLB viewer will only
play the embedded portion of the motion. To see the full result use the game.

The first key or pointer press unlocks Web Audio. Player movement and
interaction sounds are synthesized in `src/player/foley.ts`. The island
soundscape loads eight [CC0 field recordings](public/audio/CREDITS.md)
as needed. Forest birds and night crickets are habitat loops controlled
by Ambience. They do not track individual animals.

The terrain shader blends layers per pixel. Footstep selection approximates
the dominant layer at each foot using collider hits, slope, elevation, trail
and woodland coverage. The movement course uses the stone sound.

On the development server use `/?model=front`, `/?model=side`,
`/?model=back`, or `/?model=face` to inspect the same asset in studio lighting.
Run `npx playwright test tests/character.spec.ts` to check geometry,
skinning, sound transitions and resting on slopes and to capture studio and
island screenshots.

### Wildlife audio foundation (11.20-A)

After unlock, `useMix.getState().wildlife?.play(animal, manager, buffer, range, level)`
accepts a resident, its simulation, a decoded one-shot AudioBuffer, an audible
range in metres (greater than one), and an optional gain above 0 and at most 1.
Reuse the same resident and buffer across calls. Playback follows the resident
relative to the player and camera yaw. It uses the existing effects path,
cave reflections and Master volume. No extra audio context is created.

A rejected call returns false without queuing a later sound. One voice can
play per resident, and leaving range or going dormant releases it on the next
soundscape update.

### Ground animal audio (11.20-B)

After sound unlock, the island loads four short [ground calls](public/audio/CREDITS.md).
Deer snort on alarm, foxes bark on player alert or escape, rabbits grunt
when they flee, and squirrels chatter when threatened. These cues respond
to existing state changes. A short species cooldown suppresses group echoes,
and the same resident waits eight seconds before calling again.

Hoof and paw contacts follow the deer and fox leg animations. Rabbit bounds
and fox pounces trigger landing impacts. Squirrel strides use a sharper
scratch while climbing. Like other foreground effects, these sounds follow
Master volume. The Ambience slider controls the background recordings.

Run `npx playwright test tests/audio.spec.ts tests/wildlife-audio.spec.ts tests/ground-audio.spec.ts`
to check unlock, spatial playback, mixing and the gate rabbit encounter.

### Stage 8.2 limitations for future refinement

- The authored clips and procedural motion could use further work on weight
  transfer and timing to approach the natural movement of motion capture.
- Foot locking reduces sliding. Check for residual slipping and clothing or
  ground clipping during sharp turns, sudden stops and steep slope changes.
- The facial rig supports blinking, gaze, eyebrow motion and basic smiles.
  A wider range of cinematic expressions would require additional controls.
- Event timing and captured audio waveforms were checked. The perceived
  realism and balance of each synthesized sound still need listening review.
- Standalone GLB playback omits the runtime gait, ground adaptation,
  expression control and swimming kicks. Review these in the game.

## Explorer controls

Walk with WASD or the arrow keys relative to the view. Hold either Shift
key to run. Press Space to jump while grounded. Drag with the left mouse
button to orbit and scroll to zoom. H toggles FPS and elevation in meters.
Losing focus clears held keys.

## Landmarks (Stage 9.2)

The island has six fixed destinations. A temporary caption names each place
on approach. Follow the gold marker and press E to inspect the feature.
Escape dismisses the response. No visits, items or progress are saved.

| Landmark | Where to look | Interaction | Development start |
| --- | --- | --- | --- |
| Gate of the Long Sun | West of the river start | Trace either pillar carving | `/?site=gate` |
| Foxglove Camp | Eastern forest above the river | Check the cold fire pit | `/?site=camp` |
| Starfall Hollow | Western hillside | Walk inside and study the blue crystals | `/?site=grotto` |
| Silverthread Falls | North edge of the eastern lake | Wade to the rock left of the falls | `/?site=falls` |
| Meridian Lookout | East of the ridge summit | Sight the horizon at the brass instrument | `/?site=spire` |
| The Petrel | Southwest beach | Inspect the broken hull from either side | `/?site=wreck` |

Development starts place Rowan a short walk or swim from the target.
Production uses the river start. The grotto is a walkable rock chamber
above the existing terrain. The waterfall uses animated sheets and spray
over the lake. Its flow does not change the physics of the lake.

`src/landmarks/sites.ts` lists placements and prompts. The workshop batches
indexed geometry by material per site. Structural triangles and inspection
surfaces feed Rapier separately. Remote sites stop drawing beyond 190 m,
and spray updates stop beyond 52 m. Rock surfaces use the existing Poly
Haven maps. Wood grain and fabric are generated locally.

For a single browser worker, run
`npx playwright test tests/landmarks.spec.ts --workers=1`.
The tests capture approach and inspection views under `screenshots/`.

## Core interactions (Stage 9.1)

At the default river start, walk left to the oak or right to the shore
boulder. Keep the object in view. A gold diamond marks the current target.
Press E to listen to a tree or examine a rock. Escape dismisses the response.
It also clears after 3.2 seconds or when the target changes. Movement,
camera control and jumping remain available throughout.

- Reach is measured from the capsule centre to the collider surface, up to
  2.4 m for trees and 2.15 m for rocks. Only grounded, non-swimming players
  can interact. Decorative pebbles, shrubs and grass have no colliders.
- `src/interaction/targets.ts` queries Rapier for nearby registered colliders,
  ranks distance and aim, then checks sight lines from player and camera.
  Detection runs at most 20 times per second plus a fresh check on E.
- To add an action, register the collider, a world-space anchor, name, verb,
  range (up to 2.6 m), optional availability check and activation callback.
  Invoke the returned cleanup before destroying the collider. See
  `src/island/interactions.ts` and `src/island/Island.tsx`.
- Both interaction sounds are synthesized locally in `src/player/foley.ts`.
  Interactions do not write to storage or track discoveries.

Run `npx playwright test tests/interaction.spec.ts` to verify input, sound,
target changes and occlusion in Chrome.

## Movement course (Milestone 2)

Use the Movement course link or open `/?course`.
Walk straight ahead
to climb the ramp, jump onto the low block on the left, or back the camera
against the taller wall on the right. The camera retracts at obstacles and
the model hides at very close range to keep the view clear.

The course has a solid perimeter. Mountains are decorative scenery.
Reload to return to the start.

## Physics range (Milestone 1)

Use the Physics range link or open `/?range` for the original fixed-camera
drop test. Space drops the ball. When a button has keyboard focus, Space
activates that button. H toggles FPS and clearance beneath the ball.

## Verify

- `npm run build` checks TypeScript and builds into dist.
- `npm run preview` serves that build locally.
- `npm test` requires Google Chrome and a free local port 4180. Playwright
  runs a dedicated Vite server and tests all three modes. Island views go to
  `screenshots/` and regression captures go to `test-results/`.

## Runtime

React Three Fiber drives the render loop. Rapier steps at 60 Hz. The
kinematic capsule handles movement before each physics step. The camera
tracks the interpolated body and sweeps a sphere for obstruction.
The development canvas exposes sampled motion data for browser tests.
The HUD reports short-term FPS, which varies with GPU load and browser throttling.

### Bird audio (11.20-C)

Robin song follows the singing state. Gulls call on alert and mallards
quack when startled before flight. Nearby birds share a short call cooldown
per species. Wing noise follows downstrokes, with a single soft air rush
when entering a fast glide. Folded wings and sustained glides do not flap.
These foreground sounds use the same Master and spatial effects path as
ground animals. The forest ambience remains independent.

### River wildlife audio (11.20-D)

Trout re-entry and duck water landings trigger a short splash. Routine
swimming wakes stay quiet. Dragonflies flutter within four metres when
starting patrol, hunting or escaping. Butterflies remain silent. The
existing river and nighttime ambience continue independently.
