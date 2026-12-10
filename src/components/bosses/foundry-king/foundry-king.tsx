import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { makeBlastTexture } from '@/components/fx/blast-textures'
import { BOSSES } from '@/constants/bosses'
import { FOUNDRY_KING as K, FOUNDRY_RIG as R, rigDirection } from '@/constants/foundry-king'
import { useGameStore } from '@/stores/use-game-store'
import { foundryLegStep } from '@/systems/bosses/foundry-king'
import type { FoundryKingState } from '@/types/boss'
import { clamp } from '@/utils/math'
import { FoundryBreath, FoundryFire } from './foundry-fire'
import { FoundryPlates } from './foundry-plates'
import { buildFoundryRig, readFoundryKing, type FoundryRig } from './foundry-rig'
import { FoundryWorkers } from './foundry-workers'

/**
 * The Foundry King: a boar on a velvet sofa riding a three-legged walking furnace.
 * Rules live in `src/systems/bosses/foundry-king.ts`. Everything here is how it looks.
 */
export function FoundryKing() {
  const { scene, animations } = useGLTF(BOSSES['foundry-king'].model)
  const rig = useMemo(() => buildFoundryRig(scene), [scene])
  const fire = useMemo(() => makeBlastTexture(true), [])
  const smoke = useMemo(() => makeBlastTexture(false), [])
  useEffect(() => () => {
    fire.dispose()
    smoke.dispose()
  }, [fire, smoke])

  const root = useRef<THREE.Group>(null)
  const hull = useRef<THREE.Group>(null)
  const motion = useRef<Motion>({ ...STILL })

  useFrame(({ clock }, delta) => {
    const boss = readFoundryKing()
    if (!boss || !root.current || !hull.current) return
    poseFoundryKing({
      boss,
      rig,
      root: root.current,
      hull: hull.current,
      motion: motion.current,
      frame: useGameStore.getState().frame,
      time: clock.elapsedTime,
      dt: Math.min(delta, 0.05),
    })
  })

  return (
    <>
      <group ref={root}>
        <group ref={hull}>
          <primitive object={rig.frame} />
          <FoundryPlates rig={rig} />
          <FoundryFire rig={rig} fire={fire} smoke={smoke} />
        </group>
      </group>
      <FoundryBreath fire={fire} smoke={smoke} />
      <FoundryWorkers scene={scene} animations={animations} rig={rig} hull={hull} smoke={smoke} />
    </>
  )
}

/** Springs and timers that only matter to the eye, so they stay out of the game state. */
interface Motion {
  walk: number
  squat: number
  tip: number
  sofaRoll: number
  sofaRollVel: number
  sofaPitch: number
  sofaPitchVel: number
  kingSlide: number
  kingSlideVel: number
  bell: number
  lastGait: number
  lastStagger: number
  deadFrame: number
}

interface Pose {
  boss: FoundryKingState
  rig: FoundryRig
  root: THREE.Group
  hull: THREE.Group
  motion: Motion
  frame: number
  time: number
  dt: number
}

function spring(value: number, velocity: number, target: number, stiffness: number, damping: number, dt: number) {
  const next = velocity + ((target - value) * stiffness - velocity * damping) * dt
  return [value + next * dt, next]
}

/** 0..1 height of a leg through its stomp: a slow wind-up, then it comes down hard. */
function stompRaise(ticks: number) {
  const u = ticks / K.stomp.hit
  if (u >= 1) return 0
  if (u < 0.7) return Math.sin(u / 0.7 * Math.PI / 2)
  const drop = (u - 0.7) / 0.3
  return 1 - drop * drop
}

/** Rotation given in the standing frame, turned into the tilted frame the GLB nodes live in. */
function fromStand(target: THREE.Quaternion, rig: FoundryRig, rotation: THREE.Quaternion) {
  return target.copy(rig.standInverse).multiply(rotation).multiply(rig.stand)
}

function poseFoundryKing({ boss, rig, root, hull, motion: m, frame, time, dt }: Pose) {
  const striding = clamp((boss.speed + Math.abs(boss.turn) * K.turnStride) / K.walkSpeed, 0, 1)
  m.walk += (striding - m.walk) * Math.min(1, dt * 6)
  m.squat += ((boss.furnaceOpen > 0 ? 1 : 0) - m.squat) * Math.min(1, dt * 4)
  m.tip += ((boss.furnaceOpen > 0 ? 1 : 0) - m.tip) * Math.min(1, dt * 5)

  if (!boss.dead) m.deadFrame = -1
  else if (m.deadFrame < 0) m.deadFrame = frame
  const failing = boss.dying > 0 ? 1 - boss.dying / K.deathTicks : boss.dead ? 1 : 0
  const fallen = boss.dead ? clamp((frame - m.deadFrame) / COLLAPSE_FRAMES, 0, 1) : 0
  const collapse = fallen * fallen

  root.position.set(boss.position.x, boss.position.y, boss.position.z)
  root.rotation.y = boss.yaw

  // Every footfall jolts the hull, and the sofa has nothing holding it down.
  for (const [i, leg] of R.legs.entries()) {
    const landed = !foundryLegStep(m.lastGait, i).planted && foundryLegStep(boss.gait, i).planted
    if (!landed) continue
    m.sofaRollVel -= leg.side * 0.75 * m.walk
    m.sofaPitchVel += (i === 2 ? 0.45 : -0.45) * m.walk
  }
  m.lastGait = boss.gait
  if (boss.stagger > m.lastStagger) {
    m.sofaRollVel += boss.plates.bell.blownFrame > boss.plates.chimney.blownFrame ? 2.4 : -2.4
    m.sofaPitchVel += 1.2
  }
  m.lastStagger = boss.stagger
  if (boss.dying > 0) m.sofaRollVel += Math.sin(frame * 0.71) * failing * 22 * dt

  const rattle = clamp(boss.stagger / 18, 0, 1) * 0.022 + failing * (boss.dead ? 0 : 0.02 + failing * 0.035)
  const sink = m.squat * 0.32 + (boss.dead ? 0.4 : failing * 0.4) + collapse * 1.25
  hull.position.y = -Math.abs(Math.sin(boss.gait * 1.5)) * 0.07 * m.walk - sink
  hull.rotation.set(
    Math.sin(boss.gait * 3 + 0.8) * 0.014 * m.walk + Math.cos(frame * 1.7) * rattle - collapse * 0.07,
    0,
    Math.sin(boss.gait) * 0.034 * m.walk + Math.sin(frame * 2.3) * rattle + collapse * 0.2,
  )

  // Legs: swing fore and aft, lift through the step, splay as the hull sinks onto them.
  const splay = Math.acos(clamp(1 - sink / LEG_LENGTH, 0.25, 1))
  for (const [i, leg] of rig.legs.entries()) {
    const step = foundryLegStep(boss.gait, i)
    const stomp = boss.stomps.find(s => s.leg === i)
    const lift = Math.max(step.lift * LEG_LIFT * m.walk, stomp ? stompRaise(stomp.ticks) * STOMP_LIFT : 0)
    const swing = stomp ? 0 : -step.reach * LEG_SWING * m.walk
    spinA.setFromAxisAngle(AXIS_Z, R.legs[i].side * splay)
    spinB.setFromAxisAngle(AXIS_X, swing)
    fromStand(leg.quaternion, rig, spinA.multiply(spinB))
    offset.set(0, lift / R.scale, 0).applyQuaternion(rig.standInverse)
    leg.position.copy(rig.legRest[i]).add(offset)
  }

  // Chimney follows the aim the rules give it.
  const { yaw, elevation } = boss.breath
  aim.set(Math.sin(yaw) * Math.cos(elevation), Math.sin(elevation), Math.cos(yaw) * Math.cos(elevation))
  fromStand(rig.cannon.quaternion, rig, spinA.setFromUnitVectors(CANNON_REST, aim))

  for (const piston of rig.pistons) {
    const stroke = boss.dead ? 0 : Math.sin(time * piston.rate * (1 + failing * 1.5) + piston.phase)
    piston.node.position.copy(piston.base).addScaledVector(piston.axis, stroke * piston.travel)
  }

  // Sofa: loose on the roof. It rocks with every step, tips off the furnace hatch, and falls at the end.
  const lean = clamp(-boss.turn * 13, -0.16, 0.16)
  ;[m.sofaRoll, m.sofaRollVel] = spring(m.sofaRoll, m.sofaRollVel, lean, 44, 2.3, dt)
  ;[m.sofaPitch, m.sofaPitchVel] = spring(m.sofaPitch, m.sofaPitchVel, 0, 52, 2.6, dt)
  m.sofaRoll = clamp(m.sofaRoll, -0.34, 0.34)
  m.sofaPitch = clamp(m.sofaPitch, -0.2, 0.2)

  const roll = m.sofaRoll * (1 - m.tip) + m.tip * SOFA_TIP + collapse * 1.3
  spinA.setFromAxisAngle(AXIS_Z, roll)
  spinB.setFromAxisAngle(AXIS_X, m.sofaPitch)
  rig.sofa.quaternion.copy(rig.standInverse).multiply(spinA).multiply(spinB)
  offset.set(
    -m.sofaRoll * 0.9 - m.tip * 1.25 - collapse * 4.2,
    Math.abs(m.sofaRoll) * 0.3 + Math.abs(m.sofaPitch) * 0.25 + m.tip * 0.6 - collapse * 2.5,
    0,
  )
  rig.sofa.position.copy(rig.sofaRest).add(offset.divideScalar(R.scale).applyQuaternion(rig.standInverse))

  // King: nothing holds him either. He slides to whichever end of the sofa is lower.
  const downhill = clamp(-(roll - collapse * 0.3) * 4.5, -KING_SLIDE, KING_SLIDE)
  ;[m.kingSlide, m.kingSlideVel] = spring(m.kingSlide, m.kingSlideVel, downhill, 30, 4.2, dt)
  rig.king.position.x = m.kingSlide / R.scale
  rig.king.rotation.z = clamp(-m.kingSlideVel * 0.12 - m.kingSlide * 0.25, -0.4, 0.4)
  rig.king.rotation.x = -m.sofaPitch * 0.6

  // Bell: rings for crews, for the furnace, and at the end for nobody.
  m.bell += ((boss.bell > 0 ? 1 : 0) - m.bell) * Math.min(1, dt * 9)
  rig.bell.rotation.z = Math.sin(time * 27) * 0.6 * m.bell
}

const STILL: Motion = {
  walk: 0,
  squat: 0,
  tip: 0,
  sofaRoll: 0,
  sofaRollVel: 0,
  sofaPitch: 0,
  sofaPitchVel: 0,
  kingSlide: 0,
  kingSlideVel: 0,
  bell: 0,
  lastGait: 0,
  lastStagger: 0,
  deadFrame: -1,
}

const AXIS_X = new THREE.Vector3(1, 0, 0)
const AXIS_Z = new THREE.Vector3(0, 0, 1)
const CANNON_REST = new THREE.Vector3(...rigDirection(R.cannon.axis))

/** Hip to foot (m), swing either side of vertical (rad), and how high a foot comes up (m). */
const LEG_LENGTH = 2.4
const LEG_SWING = 0.3
const LEG_LIFT = 0.55
const STOMP_LIFT = 1.6
/** How far the sofa leans off the furnace hatch while it stands open (rad). */
const SOFA_TIP = 0.62
/** How far the king slides either way across the seat (m). */
const KING_SLIDE = 0.55
/** Ticks the wreck takes to settle once the furnace goes. */
const COLLAPSE_FRAMES = 70

const spinA = new THREE.Quaternion()
const spinB = new THREE.Quaternion()
const offset = new THREE.Vector3()
const aim = new THREE.Vector3()
