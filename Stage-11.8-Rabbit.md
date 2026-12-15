# Open World Explorer · Milestone 11
## Stage 11.8 — Rabbit

**Status** — Proposed scope, awaiting approval<br>
**Baseline** — Stage 11.7, Roe Deer herd behavior ([066b02c](https://github.com/bdtanbir/Open-World-Explorer/commit/066b02c))

## Goal

Introduce Rabbit as the second fully realized wildlife species. A player entering a clearing should see rabbits feeding independently, pausing to listen and moving in short hops. A sudden approach should scatter them toward available cover. After the player withdraws, each rabbit should emerge at its own pace.

The stage assignment is confirmed. The details below are recommendations based on the existing wildlife architecture. The full Milestone 11 roadmap was unavailable for cross-checking.

## 1. Existing systems and dependencies

Rabbits already participate in deterministic population distribution and ground movement. Stage 11.8 adds their visible model, animation, locomotion and decision-making.

| System | Reuse or extension |
|---|---|
| `species.ts`, `habitat.ts` | Retain clearing preferences, environmental sampling and population budgets. |
| `population.ts`, `spatial.ts` | Reuse persistent identities, territories, activation and nearby-animal queries. |
| `simulation.ts` | Keep the fixed-step clock, distance tiers and interpolation. |
| `movement.ts` | Reuse ground safety, obstacle avoidance and home limits. Add hop timing and landing checks. |
| `response.ts`, `routine.ts` | Reuse perception inputs and scheduling concepts. Keep Rabbit decisions independent of deer states. |
| `animation.ts`, `rendering.ts` | Reuse terrain contact, shared asset ownership, detail levels and disposal patterns. |
| `Wildlife.tsx`, `diagnostics.ts` | Load rabbits alongside deer and expose development-only observations. |

The existing Three.js, React Three Fiber, GLTF generation and loading tools, terrain sampling, player snapshot, world clock and Playwright setup should be sufficient. No additional runtime dependency is anticipated.

### Starting configuration

| Property | Existing value |
|---|---:|
| Population cap | 16 island-wide, 4 per region |
| Local group size | 2–4 |
| Territory radius | 10 m |
| Spawn clearance | 0.55 m |
| Movement footprint radius | 0.22 m |
| Normal speed | 1.35 m/s |
| Maximum grade | 0.38 |
| Maximum habitat elevation | 20 m |
| Preferred activity | Dawn and dusk |

Retain these values initially. Document any changes supported by gameplay observations.

## 2. Model and appearance

Create an original wild rabbit consistent with the island and Roe Deer art direction. Target a body length of 35–45 cm for the first scale review.

- Shape a compact body with rounded hindquarters, folded hind legs, small forepaws and a short tail with a pale underside.
- Give the rabbit independently articulated ears, dark reflective eyes, a small nose and subtle whiskers.
- Use brown-grey fur with a lighter muzzle and belly. Vary coat and size subtly across individuals.
- Generate a weighted skeleton and near and far meshes using the existing mesh utilities. Share geometry and materials across rabbits while keeping poses independent.

## 3. Animation and movement

### Hop cycle

**Crouch → Hind-leg push-off → Airborne extension → Forepaw landing → Hind-leg recovery**

The simulation should own displacement and hop timing. The animator should use the same phase to coordinate the spine, legs, paws and ears. Validate the landing and intervening path before launch. Favor changes of direction at landing, with safe interruption when an obstacle blocks the path.

| Movement | Proposed speed range |
|---|---:|
| Feeding reposition | 0.3–0.8 m/s |
| Relaxed hopping | 0.8–1.5 m/s |
| Active exploration | 1.5–2.5 m/s |
| Escape sprint | 4.5–7 m/s |

These are initial tuning targets. Verify scale, cadence, stopping distance and turning room in the existing 10 m territory before finalizing them.

### Pose and animation coverage

| Activity | Visible cues |
|---|---|
| Idle and listening | Breathing, weight shifts, irregular nose twitches and independent ear flicks |
| Foraging | Head lowering, nibbling and small repositioning hops |
| Travel and flight | Short hops, repeated bounds, longer escape strides and responsive ear motion |
| Alert and lookout | Raised head, upright ears and occasional hind-leg stance |
| Freeze | Low, nearly motionless defensive posture |
| Rest and grooming | Folded legs, relaxed ears and brief face cleaning |
| Recovery | Cautious scanning before feeding or moving again |

Check for paw sliding, hovering, ground penetration, repetitive timing and snapping during transitions.

## 4. Habitat and cover

Favor grassy clearings, meadow edges and open woodland margins with nearby shelter. Respect water boundaries, steep terrain, protected landmarks, structures, obstacles and existing habitat exclusions.

When threatened, sample a bounded set of nearby destinations using available woodland, tree, rock and terrain information. Favor reachable points that increase distance from danger and provide concealment while maintaining physical clearance. Revalidate cached destinations before use. If cover is unavailable, choose a safe open escape route and reassess at the next landing.

## 5. Behavior and social intelligence

| Situation | Roe Deer | Proposed Rabbit behavior |
|---|---|---|
| Ordinary travel | Continuous walking and trotting | Short hops separated by irregular pauses |
| Feeding | Longer grazing sessions | Frequent short bouts and repositioning |
| Social spacing | Cohesive herd | Loose feeding group with independent destinations |
| Uncertain threat | Watch and retreat | Listen, scan and freeze |
| Immediate danger | Coordinated flight | Scatter toward individually reachable cover |
| Recovery | Gradual herd regrouping | Emerge independently and return to familiar feeding areas |

### Threat response

1. Use player distance, movement speed, approach direction, line of sight, occlusion and nearby alarms to assess danger.
2. Interrupt feeding or grooming to listen. Freeze if the threat remains uncertain. Return to the prior activity if it passes.
3. Allow immediate close threats to bypass freezing. Accelerate into escape bounds and select a safe route.
4. Stay near shelter, scan and reassess. Resume flight if danger returns.
5. Recover gradually after withdrawal. Vary the delay before each rabbit resumes normal activity.

Keep alarm propagation local and bounded. Prevent repeated relaying from sustaining panic. Preserve personal space without forcing all rabbits toward a shared destination.

## 6. Daily routines

Use the world clock and individual hunger, fatigue and perceived safety to influence activity. Vary timing between rabbits.

| Period | Preferred activity |
|---|---|
| Dawn | Active feeding and exploration |
| Morning | Feeding, grooming and short movements |
| Midday | More frequent rest near cover |
| Afternoon | Occasional feeding and vigilance |
| Dusk | Increased exploration and feeding |
| Night | Intermittent activity and sheltered rest |

Keep dedicated shoreline drinking navigation specific to deer for this stage.

## 7. Performance and lifecycle

| Tier | Proposed processing |
|---|---|
| Near | Full animation, perception and hop detail |
| Mid | Reduced decision frequency and animation detail |
| Far | Simplified movement and visual updates |
| Dormant | Preserve existing inactive behavior |

Keep hop progress consistent across tier transitions. Use spatial queries, bounded cover searches and shared assets. Avoid per-frame geometry creation and dedicated dynamic physics bodies. Verify reactivation, unloading and disposal with both species present.

## 8. Proposed implementation sequence

| Step | Deliverable | Depends on |
|---|---|---|
| 11.8.1 | Generate the Rabbit model, skeleton and coat. | Existing mesh tools |
| 11.8.2 | Validate scale, rendering, detail levels and resource ownership. | 11.8.1 |
| 11.8.3 | Animate idle, feeding, ears, lookout and resting poses. | 11.8.2 |
| 11.8.4 | Synchronize hopping, turning, terrain contact and landing checks. | 11.8.2–3 |
| 11.8.5 | Connect clearing residents to exploration and feeding destinations. | 11.8.4 |
| 11.8.6 | Implement perception, freezing, flight, cover selection and recovery. | 11.8.5 |
| 11.8.7 | Add daily routines, personal spacing and local alarm responses. | 11.8.6 |
| 11.8.8 | Tune distance tiers, mixed-species performance and lifecycle. | 11.8.7 |
| 11.8.9 | Complete targeted regressions, browser verification and evidence capture. | 11.8.8 |

### Proposed files

| New file | Responsibility |
|---|---|
| `tools/wildlife/rabbit.mjs` | Model generation and rigging |
| `public/assets/wildlife/rabbit.glb` | Generated model |
| `src/wildlife/rabbitAnimation.ts` | Skeletal animation and poses |
| `src/wildlife/rabbitMovement.ts` | Hop timing, displacement and landings |
| `src/wildlife/rabbitBehavior.ts` | Routines, vigilance, social responses and cover |
| `src/wildlife/rabbitRendering.ts` | Asset ownership and rendering |
| `tests/wildlife-rabbit.spec.ts` | Model and animation checks |
| `tests/wildlife-rabbit-behavior.spec.ts` | Movement and behavior checks |

Integrate through `Wildlife.tsx`, `population.ts` and `diagnostics.ts`. Adjust shared movement, species, rendering or perception code only where required. Keep deer-specific gait, herd and routine logic isolated.

## 9. Targeted verification and acceptance criteria

### Automated checks

- [ ] Verify scale, skeleton, normalized skin weights, independent poses, shared resources and disposal.
- [ ] Confirm deterministic placement, population caps, group sizes and valid habitat.
- [ ] Compare hop progression, displacement and landings at 30, 60 and 120 FPS.
- [ ] Exercise uneven terrain, water, trees, rocks, blocked landings and unavailable cover.
- [ ] Verify spacing, freeze and immediate escape paths, bounded alarm propagation and recovery.
- [ ] Confirm individual variation across dawn, midday, dusk and night.
- [ ] Exercise tier changes, activation and reactivation without position jumps or replayed dormant time.
- [ ] Run focused Roe Deer regressions for any changed shared systems.

### Browser gameplay

Use actual player controls and record the location, time of day and conditions for each encounter.

| Scenario | Pass condition |
|---|---|
| Observe a clearing | Rabbits feed independently, pause, listen and maintain space. |
| Approach slowly, then stop | Rabbits show vigilance and can resume activity when the threat subsides. |
| Sprint toward a group | Rabbits react at varied times and take safe, distinct routes where terrain permits. |
| Withdraw after flight | Rabbits scan, emerge independently and resume ordinary activity. |
| Follow across slopes and obstacles | Hop phases match travel, with stable landings and no persistent clipping or sliding. |
| Compare times of day | Activity preferences change without synchronizing every rabbit. |
| Observe deer and rabbits together | Both species remain functional. Compare frame times and active counts against the same scene before integration. |

### Review package

Provide close-up and gameplay screenshots covering feeding, mid-hop, landing, alert, freeze, scattering and recovery. Include a gameplay recording, changed files, targeted test results, performance observations, known limitations and untested cases.

## 10. Scope boundaries and approval

Defer underground burrow interiors, digging, terrain deformation, breeding, offspring, predator hunting, food-chain simulation, capture, feeding by the player, domestication and subsequent species.

**Definition of done** — Rabbits are recognizable at gameplay scale, move through coordinated hops, forage and rest independently, respond to threats, seek safe cover where available and recover naturally. Targeted checks and browser evidence demonstrate coexistence with Roe Deer and document performance.

**Decision requested** — Approve the proposed Stage 11.8 scope and verification criteria before implementation begins.
