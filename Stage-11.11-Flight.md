# Stage 11.11 — Flight & Perching Foundation

This stage adds reusable flight and branch contact mechanics. The two articulated test instruments are development fixtures. Robin and Gull still have no production model, flight controller or behavior. The normal island retains its existing population and simulation timing.

## Preview in development

Start the existing Vite development server and append one of these query strings to its base URL. Press **D** to toggle path and corridor guides. The studio runs scripted requests in a separate instance of the existing fixed-step scheduler.

| Query | Exercise |
|---|---|
| `/?flight=branch&site=river&hour=15&still` | Dry ground to an oak branch, fold, turn, launch and land back on the ground |
| `/?flight=coast&site=coast&hour=15&still` | Broad wings, powered ascent, banked glide over the sea and a beach landing |
| `/?flight=abort&site=river&hour=15&still` | Cancel an approach, release the claim and return to dry ground |
| `/?flight=traffic&site=coast&hour=15&still` | Launch 26 test rigs with staggered departures and shared collision queries |

The canvas exposes `data-flight` in the studio, including state, speed, altitude above the surface, bank, phase, claims, controller count, recent probe count and position. The yellow guides identify support points, corridors and projected motion. The teal line shows the recent path.

## Integration contract

1. Construct one `FlightWorld` and one `PerchSystem` per participating landscape. Pass the same scenery solids to both. Supply fixed-structure and dynamic occupancy callbacks. Each callback receives the sphere centre in world coordinates and its radius in metres. The development adapter includes the player and climbing Squirrels.
2. Supply a `FlightProfile` using metres, seconds and radians. Choose a validated dry start from `world.ground` or a local branch from `perches.candidates`. Support exit directions point away from contact. The landing approach travels in the opposite direction. Use a unique stable owner ID for each controller.
3. Create a `FlightMotion` at the chosen support. Its position is the body centre. Use that vector as the authoritative position while flying. A species controller owns timing and destinations and should check the boolean result of each request. Call `launch()` from a settled pose, `flyTo(point, mode)` for powered, glide or escape steering, `land(site)` for a reserved approach and `abort()` to go around. Supply a new destination after an abort. A waypoint alone does not request touchdown.
4. Let the existing scheduler invoke `steer`, `step` and `interpolate`. Use the interpolated pose for rendering only. Register the controller once. A future species that also walks should hand control between movement modes at a validated contact and update its population grid on relocation. This stage leaves production registration unchanged.
5. Bind actual bones to `FlightAnimator` in shoulder-to-tip order. Use +Y up and +Z forward. The root scale and rig's sole height must match the profile's foot drop. `FlightVisual` applies heading, pitch, bank and surface alignment. Pass the current tier, camera distance, branch attachment and visibility. The detail callback can switch meshes or hide secondary parts.
6. Forward distance-tier changes through `setTier`. Call `suspend()` for temporary removal and `resume()` on re-entry. Temporary approaches are released, while occupied contacts survive suspension. Final disposal releases the controller's claims and spatial entry. Dispose the shared perch service after its consumers and release renderer resources through their owners.

## Constraints and verification scope

- Steering samples a bounded local fan. It can reject a blocked route or go around. Long-range path selection belongs to the caller.
- Clearance uses terrain, the zero-height water plane, fixed geometry queries, trunk and rock bounds, and the currently exposed lower woody segments. It does not simulate individual feather, leaf or twig collisions, waves, water landings or moving supports.
- The shared branch transform uses the original tree instance rotation and scale. A conservative 27 m cutoff hides branch-attached visuals before simplified tree geometry can omit their support.
- The synthetic skeleton exercises articulation and contact. Species-specific morphology, feather meshes, behavior and final tuning remain future work.
- Targeted coverage lives in `tests/wildlife-flight.spec.ts`, `tests/wildlife-perching.spec.ts`, `tests/wildlife-flight-animation.spec.ts` and `tests/wildlife-flight-browser.spec.ts`. Existing wildlife and scenery checks were selected individually. Comprehensive regression remains reserved for Stage 11.21.
