# Open World Explorer · Milestone 11
## Stage 11.9 — Fox

**Status** — Implemented locally, awaiting review<br>
**Baseline** — Stage 11.8, Rabbit (`d1fc1f7`)<br>
**Decision** — Build a standalone Fox using the existing wildlife foundation, a minimal backward-compatible movement extension and independent Fox behavior.

This document records the approved implementation plan. Numeric animation, perception and performance targets are starting points for verification. The stage assignments come from the project owner. The full Milestone 11 roadmap was unavailable in the repository for independent comparison.

## 1. Player experience and scope

Introduce the red fox as the third fully realized wildlife species on Juniper Isle. At dusk, a player might spot a solitary fox trotting along a woodland edge. It slows, lowers its body to investigate a patch of grass, pauses to listen, notices the player and quietly withdraws. If pursued, it sprints toward shelter, watches from cover and eventually resumes its patrol.

**Stage 11.18 — Cross-Species Interactions owns all predator–prey behavior.** In Stage 11.9, stalking is a gait used to investigate environmental locations only. A fox must be able to complete its entire routine in a world without Rabbits.

## 2. Architecture and dependencies

The existing population already places Fox residents and gives them ground motion. This stage adds their visible representation and independent decisions. Roe Deer provides a precedent for continuous locomotion, terrain contact and graduated responses. Rabbit provides a precedent for keeping species behavior, animation and rendering in separate modules.

| Existing component under `src/wildlife/` | Integration |
|---|---|
| `species.ts`, `habitat.ts` | Retain placement constraints and cover sampling. Add dawn to Fox activity. |
| `population.ts`, `spatial.ts` | Retain individual IDs, territory assignments, spatial indexing, activation and generic physical separation. |
| `simulation.ts` | Keep the fixed-step clock, distance tiers and interpolation unchanged. |
| `movement.ts` | Reuse ground validation, acceleration, arrival, turning, home limits, obstacle avoidance and recovery. Add optional destination speed control. |
| `routine.ts`, `response.ts` | Use Roe Deer scheduling and perception as references. Keep Fox decisions independent of deer needs, herd logic and warnings. |
| `rabbitBehavior.ts`, `rabbitMovement.ts` | Follow the separation of responsibilities. Leave hopping, freezing, scattering and Rabbit alarms untouched. |
| `animation.ts`, `rendering.ts` | Reuse interpolated ground poses, terrain-contact techniques, shared asset ownership, LOD and disposal patterns. |
| `Wildlife.tsx`, `diagnostics.ts` | Integrate loading, frame updates, cleanup and development observations. |

Existing dependencies include Three.js, React Three Fiber, Rapier fixed-geometry queries, the GLB generation and loading workflow, world clock, terrain sampler, player snapshot and Playwright. No new runtime package, animal collider, global navigation service or simulation scheduler is anticipated.

### Starting configuration

| Property | Baseline and decision |
|---|---|
| Population | Up to 4 island-wide, 1 per region, group size 1 |
| Home radius | 24 m |
| Spawn clearance | 0.85 m |
| Movement footprint radius | 0.34 m, validate against the model |
| Normal speed reference | 1.85 m/s |
| Acceleration | 2.8 m/s² |
| Turn rate and minimum radius | 2.7 rad/s and 0.72 m |
| Maximum grade and elevation | 0.55 and 34 m |
| Habitat | Existing `cover` preference |
| Activity | Extend dusk and night to include dawn |

Retain these defaults initially except for dawn. Document tuning changes with gameplay or simulation evidence.

## 3. Original model and rig

Generate an original red fox matching the visual style of Roe Deer, Rabbit and the island. Build a lean, elongated torso, narrow pointed muzzle, angular cheeks, upright triangular ears, dark nose and eyes, slender dark lower legs and a bushy pale-tipped tail. Use a russet upper coat, cream throat, chest and underside, and dark ear backs. Check that the silhouette reads as a fox at gameplay distance.

| Measurement | First review target |
|---|---|
| Shoulder height | 35–42 cm |
| Head and body length | 60–75 cm |
| Tail length | 35–45 cm |
| Individual scale variation | Approximately ±6% |

Compare against the player, vegetation and both existing species. Generate weighted near and far meshes with the existing rig utilities. Export a standalone `fox.glb`. Share geometry and materials while keeping each skeleton independent. Seed subtle coat and size variation per individual.

Rig the root, pelvis, flexible spine, chest, neck, head, jaw and independent ears. Give each foreleg shoulder, elbow, wrist and paw articulation, and each hindleg hip, knee, hock and paw articulation. Use a segmented tail with at least base, middle and tip control for balance, turns and curled resting poses.

## 4. Locomotion and animation

| Gait | Proposed speed | Motion and purpose |
|---|---:|---|
| Stalk | 0.25–0.65 m/s | Lower shoulders and pelvis, extend the neck, steady the head, shorten steps and pause to listen near an environmental point. |
| Walk | 0.75–1.35 m/s | Relaxed four-beat steps, slight shoulder and hip movement, quiet head and tail during local exploration. |
| Trot | 1.6–2.8 m/s | Coordinated diagonal pairs, longer stride and subtle suspension during territorial travel. |
| Sprint | 4.5–6.5 m/s | Short evasive gallop with hind-leg propulsion, spinal extension and compression, tail stabilization and progressive braking. |

Simulation owns displacement. Advance gait phase from actual interpolated travel distance. Blend gait using measured speed and intent, preserving phase through normal transitions. Adapt paw placement to sampled terrain, preserve stance contacts and apply terrain pitch and roll. Check the paws, chest and tail on slopes and through turns. Tune sprint speed against braking distance and available space within a 24 m territory.

Secondary poses include breathing, ear twitches, head turns, ground and air sniffing, alert stance, sitting, lying down, curled sleep, rising, looking back and responsive tail carriage. Blend rest and wake transitions, including when the player startles a sleeping fox.

## 5. Habitat and territory

Favor traversable woodland, forest edges, sheltered ground beside trees and safe positions near rocks. Allow occasional crossings of grassy openings. Give exposed beaches low priority. Avoid camps and discovery landmarks, and reject water, unsafe grades and obstructed positions.

Reuse the existing woodland and rock-based cover score. At decision points, sample a bounded set of candidates. Rank them by cover, clearance, slope, elevation, route feasibility, home distance and, during evasion, separation and direction relative to danger. Validate movement through the shared ground controller. Cover must be reachable beside scenery.

If ideal shelter is unavailable, try a less exposed safe location, then a lateral route that increases separation. If blocked, stop and reassess with a bounded retry delay. Avoid teleporting, forcing positions or repeatedly choosing an inaccessible point.

Each fox retains its ID, assigned territory, independent seeded random stream, preferred shelter, activity and rest timers, caution and curiosity variation, last disturbance and a short history of visited locations. Vary patrol destinations to avoid immediate revisits and repetitive loops. Territory ownership means individual home-range use. No leader, shared alerts, packs or territorial disputes are required.

## 6. Independent behavior and daily routine

Keep behavioral state separate from gait. A patrol can alternate between walking and trotting, and withdrawal can accelerate without becoming a sprint.

| States | Responsibility |
|---|---|
| `idle`, `observe` | Pause, listen and scan. |
| `patrol`, `returnHome` | Travel between varied local destinations and return toward shelter. |
| `investigate`, `stalk` | Examine a terrain point such as grass, a rock edge or a sheltered patch. Never select an animal. |
| `rest`, `sleep` | Sit, lie down or curl up in shelter with reduced awareness. |
| `alert`, `withdraw` | Assess player pressure and increase distance cautiously. |
| `flee`, `hide`, `recover` | Escape, watch from cover and gradually resume ordinary activity. |

Prioritize ground safety, immediate player danger, evasion and recovery, territorial goals, fatigue and daily routine, investigation and patrol, then ambient idle behavior. Keep hard movement constraints active throughout.

Use the existing world-hour provider and existing time boundaries where available. Vary transition timing by individual, fatigue, recent activity, shelter and disturbances.

| Period | Expected routine |
|---|---|
| Dawn | Active patrol and investigation, then return toward shelter |
| Morning | Short exploration and increasing rest |
| Midday | Mostly sheltered rest or sleep |
| Afternoon | Intermittent movement and observation |
| Dusk | Highest activity, leaving shelter to patrol |
| Night | Woodland travel and investigation with intermittent rest |

Avoid synchronized waking or sleeping. Decelerate before settling, curl the tail during sleep and allow strong disturbances to interrupt rest. No prey-dependent hunger or feeding is needed.

## 7. Player awareness and evasion

Use player distance, movement speed, approach inferred over time, Fox facing, fixed-geometry visibility, recent disturbance, current state and individual caution. Throttle checks, stagger them across individuals and reject distant cases before raycasting.

| Initial distance band | Typical response when detected |
|---|---|
| Beyond 25 m | Continue ordinary activity |
| 16–25 m | Occasionally observe noticeable movement |
| 9–16 m | Become alert and consider withdrawal |
| 5–9 m | Withdraw strongly or flee |
| Within 5 m | Evade immediately |

Treat these bands as tuning guides. Visibility, movement and accumulated awareness influence the outcome. Allow sudden close approaches to skip intermediate states. Use separate escalation and recovery thresholds to prevent oscillation.

Prefer safe exits away from the player and toward natural cover. Try lateral alternatives around obstacles. Remember the last disturbance briefly after losing sight. Once pressure subsides, slow near cover, look back, wait for a variable interval, resume walking and return toward home as needed. Never attack, chase or intentionally approach the player.

## 8. Runtime integration and lifecycle

- Attach an optional `FoxBehavior` to each Fox `Individual` in `Population`. Derive a behavior seed from the individual ID independently of movement randomness. Supply ground motion, ground world, world hour and player snapshot. Avoid dependencies on Rabbit or Roe Deer controllers.
- Extend `GroundMotion.setDestination()` minimally to accept an optional requested cruise speed. Preserve the current default randomized cruise and existing bank argument semantics. Reuse `respond()` and `resume()` for evasion. Keep ordinary movement, stopping and recovery under shared control.
- Preserve identity and behavior on ordinary deactivation. Retain existing visibility checks and activation hysteresis around 85 m and 100 m. Remove controller and update references on final disposal.
- Load the GLB once per wildlife lifecycle. Dispose of assets arriving after unmount. Release individual skeletons and shared resources according to existing ownership rules. Clear development diagnostics on cleanup.
- Expose development-only observations for identity, state, gait, speed, pose, activity and response. Keep production frame updates free of React state churn.

| Tier | Player distance | Behavior scheduling |
|---|---:|---|
| Near | Up to 20 m | 20 Hz |
| Mid | Over 20 through 45 m | 10 Hz |
| Far | Over 45 through 85 m | 2.5 Hz |
| Dormant | Beyond 85 m while registered | Skip expensive Fox decisions and movement |

Retain fixed-step movement and interpolated visuals. Never replay dormant movement on reactivation. Use near/far detail hysteresis and lower animation frequency with distance. Tune visibility against the Fox silhouette. Skip inactive or invisible models, bound candidate searches, avoid global animal scans and minimize frame allocations.

## 9. Proposed files

| New file | Responsibility |
|---|---|
| `tools/wildlife/fox.mjs` | Original mesh generation, rigging, skinning and export |
| `public/assets/wildlife/fox.glb` | Generated asset |
| `src/wildlife/foxAnimation.ts` | Gaits, paw contact, posture and secondary motion |
| `src/wildlife/foxBehavior.ts` | Territory, routine, investigation, awareness and evasion |
| `src/wildlife/foxRendering.ts` | Asset instances, LOD, updates and disposal |
| `tests/wildlife-fox.spec.ts` | Asset, animation, rendering and browser tests |
| `tests/wildlife-fox-behavior.spec.ts` | Deterministic habitat, routine and response tests |
| `Stage-11.9-Fox.md` | This approved plan and eventual verification record |

| Existing file | Intended change |
|---|---|
| `src/wildlife/species.ts` | Dawn activity and evidence-based tuning |
| `src/wildlife/population.ts` | Controller registration, updates and cleanup |
| `src/wildlife/movement.ts` | Optional cruise speed |
| `src/wildlife/Wildlife.tsx` | Loading, rendering, observations and lifecycle |
| `src/wildlife/diagnostics.ts` | Fox development observations |
| `tests/wildlife-movement.spec.ts` | Requested speed and unchanged default behavior |
| `tests/wildlife-population.spec.ts` | Activation, identity, caps and disposal |

Change `tools/wildlife/rig.mjs`, `src/wildlife/habitat.ts` or `src/wildlife/rendering.ts` only if existing helpers prove insufficient and the change is reusable. Update `README.md` if consistent with project documentation.

## 10. Implementation sequence

1. **Baseline and contracts.** Record existing wildlife checks and performance, inspect seeded Fox placement, define behavior states and add focused movement regression coverage. Establish a reproducible comparison before changing shared motion.
2. **Model and rig.** Generate both detail levels, skin the skeleton, export the GLB and verify scale, silhouette, skinning and independent poses.
3. **Movement and animation.** Add optional cruise speed, implement all four gaits and secondary poses, then validate transitions, turns and terrain contacts.
4. **Independent routines.** Wire the seeded controller to population updates. Add patrol, shelter selection, environmental investigation, time preferences and return-home behavior. Demonstrate a complete day without other animals or player intervention.
5. **Player response.** Implement detection, withdrawal, evasion, cover fallback, disturbance memory and recovery. Verify interrupted rest and blocked exits.
6. **Integration and review.** Finish rendering, diagnostics and cleanup. Tune LOD and scheduling, run regression checks, compare performance and prepare visual evidence.

## 11. Targeted acceptance checks

This is the original acceptance checklist. Section 14 records the targeted verification performed for this review. Comprehensive testing is deferred to Stage 11.21.

### Model and motion

- [ ] Load both mesh levels. Validate required bones, normalized weights, valid joint indices, proportions and silhouette.
- [ ] Verify independent poses, ear and tail motion, shared resource ownership and final disposal.
- [ ] Observe four-beat walk, diagonal trot, low careful stalk and galloping sprint. Measure stance drift and terrain contact on flat ground, slopes and turns.
- [ ] Confirm actual distance drives gait phase. Check stopping, interrupted gait changes, braking near obstacles and transitions into and out of rest.
- [ ] Confirm unchanged default movement for Roe Deer and Rabbit, including Rabbit hops and deer bank handling.

### Habitat, territory and routines

- [ ] Repeat seeds and compare IDs and placements. Enforce island and regional caps, solitary residency and valid terrain.
- [ ] Verify varied routes stay within allowed bounds, prefer reachable cover and recover from inaccessible destinations without permanent stalls.
- [ ] Compare representative seeded runs across dawn, midday, dusk and night. Confirm higher dusk and night activity than midday, dawn activity and independent rest timing.
- [ ] Exercise midnight rollover, time changes, interrupted sleep and reactivation without movement replay.

### Player encounter scenarios

| Scenario | Expected observation |
|---|---|
| Stationary distant player | Ordinary activity or brief observation |
| Slow approach | Attention followed by possible withdrawal |
| Sprint or sudden close approach | Rapid escalation and safe flight |
| Approach behind fixed scenery | Reduced visual detection |
| Block direct escape | Lateral route or safe reassessment |
| Continue pursuit | Sustained evasion without repeated premature calming |
| Withdraw | Watchful pause, recovery and resumed routine |
| Disturb a sleeping fox | Wake, assess and evade when necessary |

### Species isolation

- [ ] Run Fox routines with no Rabbits present. Verify environmental targets never use animal positions or species queries.
- [ ] In mixed scenes, confirm generic collision separation remains intact. Verify no Fox-triggered Rabbit alarm, pursuit, pounce, kill, feeding or population change.
- [ ] Run existing Roe Deer and Rabbit behavior and rendering regressions.

### Performance and lifecycle

- [ ] Exercise rapid traversal, tier changes, visible boundary crossings and repeated re-entry. Check for duplicate models, controllers, invalid positions and identity resets.
- [ ] Check distance-based animation, LOD transitions and inactive work. Verify delayed loads after unmount and repeated mount/dispose cycles leave no growing resource count or stale diagnostics.
- [ ] Check browser console errors. Compare median and 95th-percentile frame times against Stage 11.8 on the same hardware, route, time and graphics settings. Record draw calls, triangles, active counts and memory. Investigate repeatable regressions above 5%.

### Original proposed commands (superseded by the targeted-only review scope)

```bash
npm run build
npx playwright test tests/wildlife-fox.spec.ts tests/wildlife-fox-behavior.spec.ts
npx playwright test tests/wildlife-movement.spec.ts tests/wildlife-population.spec.ts tests/wildlife-foundation.spec.ts
npx playwright test tests/wildlife-deer.spec.ts tests/wildlife-rabbit.spec.ts tests/wildlife-rabbit-behavior.spec.ts tests/wildlife-response.spec.ts tests/wildlife-routine.spec.ts
npx playwright test tests/wildlife-*.spec.ts
```

Run broader project regression checks where appropriate.

## 12. Review package and completion

Capture a close-up, side-profile walk, woodland trot, environmental stalk, sprint, alert stance, sheltered rest and curled sleep. Include dawn, dusk, night and mixed-species gameplay views. Record a continuous encounter from patrol and investigation through player detection, withdrawal, sprint, cover selection and recovery.

Report changed files, test results, before-and-after performance, known limitations and untested cases. The stage is complete when the Fox is recognizable at gameplay scale, moves convincingly through all four gaits, follows an independent woodland routine, evades the player safely, recovers naturally and coexists with existing wildlife within the verified lifecycle and performance constraints.

## 13. Deferred work

**Reserved for Stage 11.18 — Cross-Species Interactions** are Rabbit detection as prey, tracking, predator-driven stalking, pursuit, hunting, pouncing, capture, killing, feeding, predator-triggered alarms, cross-species threat communication and population consequences. Do not add speculative hunting states or unused prey interfaces in Stage 11.9.

Other exclusions include breeding, offspring, excavation, den interiors, territorial combat, packs, domestication, player feeding, attacks on the player, food-chain simulation, additional species and a replacement navigation or physics architecture.

## 14. Implementation review · 15 December 2026

The new generator produces a 537 KiB Fox GLB with 8,816 near and 2,316 far triangles. The Fox uses its own behavior, animator and rendering modules. The shared leg solver accepts scale and sole offset with the original Deer defaults. Ground motion accepts an optional positive cruise speed. Covered destinations use normal route steering. If no covered endpoint is available, a short evasive crossing uses existing braking-distance probes. Rabbit and Roe Deer controllers are unchanged. No hunting or cross-species signals were added.

### Targeted results

20 selected checks passed in one Playwright run with one worker. TypeScript checking and Git whitespace checking also passed. No comprehensive suite was run.

| Focus | Passed | Coverage |
|---|---:|---|
| Fox behavior | 6 | Seeded routines, time changes, player response, blocked and exposed routes, sleep, reactivation and Rabbit isolation |
| Fox asset and gameplay | 3 | Skinning, shared resources, LOD hysteresis, four gaits, slope contacts, live coastal escape and recovery |
| Shared movement | 4 | Frame-rate consistency, real island traversal, braking and optional cruising speed |
| Roe Deer | 3 | Terrain contacts, posture changes and browser camp approach |
| Rabbit | 4 | Hop timing, inactive identity, planted paws and browser scattering and recovery |

The slope test measures world-space paw positions through turns with maximum permitted contact error of 6 mm and stance drift of 5 mm. The open-ground test initially reproduced a failure to leave exposed ground and passed after the fallback was added.

### Browser evidence

- [Player camera](recordings/stage-11.9-fox/player.mp4) and [close follow camera](recordings/stage-11.9-fox/follow.mp4) are separate continuous Chrome runs using keyboard movement at the coastal start. Loading time was trimmed. The second run uses a temporary camera override for observation only.
- [13 screenshots](screenshots/stage-11.9-fox/) include dawn, daytime sleep, dusk and nighttime. The follow run showed stalking, ground investigation, patrol, alert, withdrawal, flight, hiding, recovery and return home. Peak observed speed was 5.6 m/s.
- The recordings predate the exposed-ground fallback. Their encounter used covered routes. The final browser regression passed after that change.

### Performance and limitations

Chrome at 1120 × 630, coastal start, fixed 06:00, seed 11107, stationary player, three windows of 120 measured animation frames after 30 warmup frames each. The comparison uses the median of the three window results. Resource counts below are from the last window.

| Metric | Stage 11.8 | Stage 11.9 |
|---|---:|---:|
| Median frame interval | 16.7 ms | 16.7 ms |
| 95th percentile interval | 16.7 ms | 16.7 ms |
| Active residents | 27 | 27 |
| Draw calls | 177 | 179 |
| Triangles | 1,151,418 | 1,153,734 |
| Renderer geometries | 52 | 54 |
| Renderer textures | 75 | 78 |

The stationary comparison exercised one far-detail Fox. It does not measure worst-case near-detail costs, GPU memory in bytes or long-session leaks. Individual window p95 values ranged from 16.7 to 16.8 ms on both builds. Trees and the interaction prompt briefly obscure the follow camera. The standard camera keeps the Fox small at range. Delayed asset delivery during unmount, repeated browser remounts, exhaustive terrain and seed combinations, and other devices were not independently tested. Review is pending. Stage 11.10 has not started.
