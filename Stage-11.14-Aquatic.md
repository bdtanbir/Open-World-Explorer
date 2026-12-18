# Stage 11.14 — Shared aquatic movement

## Inspect on Juniper Isle

Open `/?site=lake&hour=13&aquatic` on the development server. Amber walks down the bank, wades, swims a loop and exits. Cyan changes depth out in the lake. The cyan overlay draws the hull through the water with a line up to the surface ring. The gauge reads metres below the displaced water surface. The overlay and the two instruments belong to a separate development simulation. They never become wildlife residents.

## Coordinates and ownership

- Island owns one `createWaterSampler` and one `WaterWakes` pool. The sampler reads metres in world X/Z and returns the physical bed elevation, visible surface elevation and nonnegative depth. Samples outside the playable margin are undefined. Both elevations use world Y.
- Surface displacement follows the water vertex shader and its clock. When changing swell frequencies, amplitude or terrain triangulation, update the CPU sampler and parity tests together. Optical absorption makes the lake look deeper than its actual 0.62 m bed at the deepest points relative to mean level.
- Share one `AquaticWorld` across interacting bodies. Supply the sampler, scenery solids, wake pool and a sphere obstruction callback for structures and moving threats. A spatial grid indexes solids and registered swimmers. Bodies reserve their positions until disposal.
- Create one `AquaticMotion` per unique owner with a radius, minimum draft, speeds, acceleration and turn rate in metres, seconds and radians. Optional bank settings permit dry ground and constrain grade. Keep draft at least the radius for a fully submerged body. Start positions must have clearance.
- Call `seek(x,z,depth)` for a waypoint. Positive depth points downward. The controller clamps target depth to draft and bed clearance. A rejected request leaves the previous goal intact. Arrival includes vertical settling. Steering probes local alternatives, so a behavior controller should choose another waypoint if a route stays blocked.
- Register the motion and its live position with `WildlifeSimulation`. Forward tier changes to `setTier` and consume the interpolated pose after visual updates. Steering runs at the simulation tier rate. Each active 20 Hz movement step checks the swept route. Dormancy freezes movement and clears wakes. Call `dispose` on permanent removal.
- The shader consumes up to 12 expanding rings shared by all aquatic bodies. Near and mid tiers emit at different rates. Far and dormant bodies emit none. Ripples expire after 1.6 seconds. The player's existing wake has its own uniform.

## Focused verification

Run `npx playwright test tests/aquatic.spec.ts tests/aquatic-browser.spec.ts tests/water.spec.ts --workers=1`. Set `AQUATIC_CAPTURE=1` for the aquatic browser test to write screenshots under `screenshots/stage-11.14` and a continuous video to `tmp/aquatic.webm`.
