# Model manifest (tracked in git)

GLB binaries are gitignored (too large) but **must exist locally** for the game to run.

| Path | Purpose |
|------|---------|
| `drone/drone.glb` | Player drone — see **Drone** section in `public/models/README.md` |
| `ball/ball.glb` | Rugby munition |
| `weapon/ak/ak.glb` | AK attached to pigs |
| `pig/pig.glb` | Skinned pig — all animation clips in one file |
| `thieves_scene/destroyed_house.glb` | Ruined house beside the Level 2 road |
| `thieves_scene/pig.glb` | Four thieves with carry, walk, dig, flee and fall clips |
| `thieves_scene/toilet.glb` | Carried toilet |
| `thieves_scene/washing_machine.glb` | Carried washing machine |
| `shelter/shelter.glb` | Destructible bunker (replaces the box placeholder) |
| `rat/rat.glb` | Skinned rats that patrol inside shelters |
| `warpigpatrol/warpigpatrol.glb` | Armed patrol in sectors 2–4 |
| `ewjammer/ewjammer.glb` | Signal jammer in sectors 3–4 |
| `soviet-drone/soviet-drone.glb` | Net carrier in sector 4 |
| `soviet-drone/cargo-net.glb` | Carried, released and attached cargo net |
| `trees/green-tree.glb` | Roadside trees that fall after a nearby blast |
| `trees/fallen-tree.glb` | Fallen log props |
| `trees/fallen-tree-2.glb` | Flat fallen-tree scatter |
| `trees/fallen-tree-3.glb` | Standing snag / leaning trunk |
| `crate/crate.glb` | Camp crates along the road |
| `granit/granit.glb` | Rocks |
| `dirt/dirt.glb` | Dirt mounds at the road edge |
| `damaged-wall/wall.glb` | Ruined wall fragments |
| `terrain/terrain.glb` | Ground patches beside the road |
| `bosses/boss-1.glb` | The Foundry King — walking furnace, king on a sofa, two mechanic rigs |

## Boss models in `bosses/`

One GLB per boss. Registry: `src/constants/bosses.ts` (`BOSSES`). Rig node names and tuning for boss 1: `src/constants/foundry-king.ts`.

`boss-1.glb` is authored nose-down and mid-stride. The game pitches it back about its front feet (`FOUNDRY_RIG.standPitch`) and levels the sofa again. It has three legs (`leg1`, `leg2`, `leg3`).

| Clip name | Rig | Game state |
|-----------|-----|------------|
| `climb.004` | `Armature` (worker 1) | Mechanic climbing onto the hull, and working on it until a work clip exists |
| `fall on back and become dead` | `Armature.001` (worker 2) | Mechanic thrown off the hull |

Both rigs are mixamo skeletons, so each clip is retargeted onto the other worker at load. Clips are matched by name (`FOUNDRY_RIG.workerClips`): a clip named `dig`, `hammer`, `work` or `repair` replaces the climb loop as the working animation with no code change.

## Pig clips inside `pig/pig.glb`

| Clip name | Game state |
|-----------|------------|
| `Walking` | Armed patrol |
| `Running` | Cowardly pigs flee |
| `Walk_Backward_While_Shooting` | Shooting (AK on RightHand) |
| `Leap_Right_and_Catch` | Catcher pigs leap at a nearby low drone |
| `Dead` | Ram or munition death |

Ignore `Armature|*|baselayer` (T-pose) and `*.001` duplicates. Registry: `src/constants/models.ts` (`PIG_MODEL`, `PIG_CLIPS`)

## Rat clips inside `rat/rat.glb`

| Clip name | Game state |
|-----------|------------|
| `Walking` | Patrol inside the shelter |
| `Fall_Dead_from_Abdominal_Injury` | Shelter destroyed |

Rats are constrained to the shelter interior (`SHELTER_INTERIOR_RATIO`). Registry: `RAT_MODEL`, `RAT_CLIPS`, `SHELTER_MODEL`.
