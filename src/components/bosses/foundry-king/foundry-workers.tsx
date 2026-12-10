import { useEffect, useMemo, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { FOUNDRY_KING as K, FOUNDRY_RIG as R } from '@/constants/foundry-king'
import { foundryWorkerHeight } from '@/systems/bosses/foundry-king'
import type { FoundryKingState, FoundryWorker } from '@/types/boss'
import { enableShadows, fitSkinnedToHeight } from '@/utils/model-fit'
import { readFoundryKing, type FoundryRig } from './foundry-rig'

interface FoundryWorkersProps {
  scene: THREE.Object3D
  animations: THREE.AnimationClip[]
  rig: FoundryRig
  /** Group that carries the hull's sway, so crews ride the machine. */
  hull: RefObject<THREE.Group | null>
  smoke: THREE.Texture
}

/**
 * The mechanics. They cost the king nothing, so they arrive in a stream, work a short shift on the hull,
 * get thrown off and end up under a leg. One pooled skinned mesh per mechanic, drawn in world space.
 */
export function FoundryWorkers({ scene, animations, rig, hull, smoke }: FoundryWorkersProps) {
  const crew = useMemo(() => buildCrew(scene, animations, smoke), [scene, animations, smoke])
  useEffect(() => () => {
    for (const mechanic of crew.pool) {
      mechanic.mixer.stopAllAction()
      mechanic.dust.material.dispose()
    }
  }, [crew])

  useFrame(({ clock }, delta) => {
    const boss = readFoundryKing()
    if (!boss || !hull.current) return

    hull.current.updateWorldMatrix(true, false)
    const dt = Math.min(delta, 0.05)
    const drawn = new Set<number>()
    for (const worker of boss.workers) {
      const mechanic = crew.pool[worker.pool]
      if (!mechanic) continue
      drawn.add(worker.pool)
      poseMechanic({ mechanic, worker, boss, rig, hull: hull.current, time: clock.elapsedTime, dt })
    }
    for (const [i, mechanic] of crew.pool.entries()) {
      if (drawn.has(i)) continue
      mechanic.root.visible = false
      mechanic.dust.visible = false
      mechanic.workerId = null
    }
  })

  return <primitive object={crew.group} />
}

type ClipRole = keyof typeof R.workerClips

interface Mechanic {
  root: THREE.Group
  mixer: THREE.AnimationMixer
  actions: Partial<Record<ClipRole, THREE.AnimationAction>>
  role: ClipRole | null
  /** Upper arm to swing while he works, set only when the GLB has no working clip of its own. */
  arm: THREE.Object3D | null
  dust: THREE.Sprite
  /** Last place he stood on the hull, to blend into the fall. */
  perch: THREE.Vector3
  workerId: string | null
}

interface MechanicPose {
  mechanic: Mechanic
  worker: FoundryWorker
  boss: FoundryKingState
  rig: FoundryRig
  hull: THREE.Group
  time: number
  dt: number
}

function poseMechanic({ mechanic, worker, boss, rig, hull, time, dt }: MechanicPose) {
  const { root, dust } = mechanic
  const isNew = mechanic.workerId !== worker.id
  mechanic.workerId = worker.id
  root.visible = true

  const onHull = worker.phase === 'climb' || worker.phase === 'work'
  const role: ClipRole = worker.phase === 'climb' ? 'climb' : worker.phase === 'work' ? 'work' : 'fall'
  if (isNew || role !== mechanic.role) playRole(mechanic, role, isNew ? 0 : 0.12)

  dust.visible = false
  root.rotation.x = 0

  if (onHull) {
    const height = foundryWorkerHeight(worker)
    const radius = rig.hullRadius(worker.bearing, height) + K.workers.standOff
    spot.set(Math.sin(worker.bearing) * radius, height, Math.cos(worker.bearing) * radius).applyMatrix4(hull.matrixWorld)
    mechanic.perch.copy(spot)
    root.position.copy(spot)
    // He faces the hull he is working on.
    root.rotation.y = boss.yaw + worker.bearing + Math.PI
    root.scale.setScalar(worker.phase === 'climb' ? Math.min(1, (worker.ticks + 1) / 8) : 1)
    mechanic.mixer.update(dt)
    if (worker.phase === 'work' && mechanic.arm?.parent) {
      // No working clip in the GLB yet: raise the tool arm and bring it down on the hull, over the looping clip.
      const lift = 0.15 + 1.2 * (0.5 + 0.5 * Math.sin(time * 9 + worker.pool * 1.9)) ** 2
      blow.set(Math.sin(root.rotation.y) * Math.cos(lift), Math.sin(lift), Math.cos(root.rotation.y) * Math.cos(lift))
      mechanic.arm.parent.getWorldQuaternion(shoulder)
      mechanic.arm.quaternion.copy(shoulder.invert()).multiply(swing.setFromUnitVectors(BONE_AXIS, blow))
    }
    return
  }

  const fall = mechanic.actions.fall
  const length = fall ? fall.getClip().duration - 0.02 : 0
  root.rotation.y = worker.yaw
  root.scale.setScalar(1)
  root.position.set(worker.position.x, worker.position.y, worker.position.z)

  if (worker.phase === 'fall') {
    // Share of the drop behind him, so the clip's collapse ends as he reaches the ground.
    const { gravity } = K.workers
    const left = (worker.velocity.y + Math.sqrt(worker.velocity.y ** 2 + 2 * gravity * Math.max(0, worker.position.y))) / gravity
    const done = worker.ticks / Math.max(1, worker.ticks + left)
    if (fall) fall.time = Math.min(length, done * R.fallCollapse)
    root.rotation.x = -Math.sin(Math.PI * done) * 0.5
    root.position.lerpVectors(mechanic.perch, root.position, Math.min(1, worker.ticks / 10))
  } else if (worker.phase === 'dead') {
    if (fall) fall.time = Math.min(length, R.fallCollapse + worker.ticks / 60)
  } else {
    // Under the foot.
    if (fall) fall.time = length
    root.scale.set(1.2, 0.14, 1.2)
    dust.visible = worker.ticks < DUST_TICKS
    const puff = worker.ticks / DUST_TICKS
    dust.position.set(worker.position.x, 0.5 + puff * 0.6, worker.position.z)
    dust.scale.setScalar(1.6 + puff * 3.4)
    dust.material.opacity = 0.75 * (1 - puff)
  }
  mechanic.mixer.update(dt)
}

function playRole(mechanic: Mechanic, role: ClipRole, fade: number) {
  const next = mechanic.actions[role]
  const previous = mechanic.role ? mechanic.actions[mechanic.role] : undefined
  mechanic.role = role
  if (!next) return

  if (previous && previous !== next) {
    if (fade > 0) previous.fadeOut(fade)
    else previous.stop()
  }
  next.reset().setEffectiveWeight(1)
  if (role === 'fall') {
    // The fall is scrubbed by hand to follow the drop, so the mixer must not advance it.
    next.setLoop(THREE.LoopOnce, 1)
    next.clampWhenFinished = true
    next.paused = true
  } else {
    next.setLoop(THREE.LoopRepeat, Infinity)
    next.setEffectiveTimeScale(role === 'climb' ? 1.7 : 1.25)
    // Start anywhere in the loop so a crew does not move in step.
    next.time = Math.random() * next.getClip().duration
  }
  if (fade > 0) next.fadeIn(fade)
  next.play()
}

function buildCrew(scene: THREE.Object3D, animations: THREE.AnimationClip[], smoke: THREE.Texture) {
  const group = new THREE.Group()
  const pool = Array.from({ length: K.workers.pool }, (_, i) => {
    const mechanic = buildMechanic(scene, animations, i % R.workers.length, smoke)
    group.add(mechanic.root, mechanic.dust)
    return mechanic
  })
  return { group, pool }
}

function buildMechanic(scene: THREE.Object3D, animations: THREE.AnimationClip[], variant: number, smoke: THREE.Texture): Mechanic {
  const spec = R.workers[variant]
  const source = scene.getObjectByName(spec.root)
  if (!source) throw new Error(`boss-1.glb has no worker rig named "${spec.root}"`)

  const body = cloneSkinned(source)
  enableShadows(body)
  body.traverse(node => {
    // Bones move the mesh far from its rest bounds, so culling by those bounds would hide him.
    if ((node as THREE.SkinnedMesh).isSkinnedMesh) node.frustumCulled = false
  })

  // root (world pose) > sized (scale) > seat (feet on the origin) > body
  const seat = new THREE.Group().add(body)
  const fit = fitSkinnedToHeight(seat, K.workers.height)
  seat.position.set(...fit.position)
  const sized = new THREE.Group().add(seat)
  sized.scale.setScalar(fit.scale)
  const root = new THREE.Group().add(sized)
  root.rotation.order = 'YXZ'
  root.visible = false

  const hand = body.getObjectByName(`${BONE_PREFIX}RightHand${spec.suffix}`)
  const tool = scene.getObjectByName(spec.tool)
  if (hand && tool) hand.add(fitTool(tool, hand, root))

  const mixer = new THREE.AnimationMixer(body)
  const actions: Mechanic['actions'] = {}
  const sources: Partial<Record<ClipRole, THREE.AnimationClip>> = {}
  for (const role of Object.keys(R.workerClips) as ClipRole[]) {
    const clip = findClip(animations, R.workerClips[role])
    if (!clip) continue
    sources[role] = clip
    actions[role] = mixer.clipAction(retarget(clip, variant, role))
  }

  const dust = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: '#8d7c66', transparent: true, depthWrite: false }))
  dust.visible = false

  return {
    root,
    mixer,
    actions,
    role: null,
    arm: sources.work === sources.climb ? body.getObjectByName(`${BONE_PREFIX}RightArm${spec.suffix}`) ?? null : null,
    dust,
    perch: new THREE.Vector3(),
    workerId: null,
  }
}

/** The tool as modelled, centred in the hand and sized against the finished mechanic. */
function fitTool(source: THREE.Object3D, hand: THREE.Object3D, root: THREE.Object3D) {
  source.updateWorldMatrix(true, true)
  const bounds = new THREE.Box3().setFromObject(source)
  const centre = bounds.getCenter(new THREE.Vector3())
  const longest = Math.max(...bounds.getSize(new THREE.Vector3()).toArray(), 0.001)

  const tool = source.clone()
  source.matrixWorld.decompose(tool.position, tool.quaternion, tool.scale)
  tool.position.sub(centre)
  enableShadows(tool)

  root.updateWorldMatrix(true, true)
  const grip = new THREE.Group().add(tool)
  grip.scale.setScalar(TOOL_LENGTH / (longest * hand.getWorldScale(new THREE.Vector3()).x))
  return grip
}

function findClip(animations: THREE.AnimationClip[], patterns: RegExp[]) {
  for (const pattern of patterns) {
    const clip = animations.find(candidate => pattern.test(candidate.name))
    if (clip) return clip
  }
  return null
}

/**
 * Both mechanics are mixamo rigs, but each clip in the GLB is keyed on only one of them.
 * This copies a clip onto the other skeleton: same bone rotations, hips travel scaled to his size.
 */
function retarget(clip: THREE.AnimationClip, variant: number, role: ClipRole) {
  const target = R.workers[variant]
  const authoredOn = R.workers.find(worker =>
    worker.suffix !== '' && clip.tracks.some(track => track.name.includes(`${worker.suffix}.`))) ?? R.workers[0]
  const size = target.height / authoredOn.height
  // On the hull the rules move him, so the hips stay where the clip starts.
  const pinned = role !== 'fall'

  const tracks: THREE.KeyframeTrack[] = []
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.')
    const node = track.name.slice(0, dot)
    const property = track.name.slice(dot + 1)
    if (!node.startsWith(BONE_PREFIX) || property === 'scale') continue

    const bone = authoredOn.suffix && node.endsWith(authoredOn.suffix) ? node.slice(0, -authoredOn.suffix.length) : node
    if (property === 'position' && bone !== `${BONE_PREFIX}Hips`) continue

    const copy = track.clone()
    copy.name = `${bone}${target.suffix}.${property}`
    if (property === 'position') {
      for (let i = 0; i < copy.values.length; i++) copy.values[i] = (pinned ? copy.values[i % 3] : copy.values[i]) * size
    }
    tracks.push(copy)
  }
  return new THREE.AnimationClip(`${clip.name}@${target.root}:${role}`, clip.duration, tracks)
}

const BONE_PREFIX = 'mixamorig'
/** Mixamo bones point down their local +Y. */
const BONE_AXIS = new THREE.Vector3(0, 1, 0)
/** Longest side of a tool in the hand (m). */
const TOOL_LENGTH = 0.5
const DUST_TICKS = 26

const spot = new THREE.Vector3()
const blow = new THREE.Vector3()
const swing = new THREE.Quaternion()
const shoulder = new THREE.Quaternion()
