import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FOUNDRY_KING as K, FOUNDRY_RIG as R, rigPoint } from '@/constants/foundry-king'
import { foundryBreathRay, foundryBreathReach } from '@/systems/bosses/foundry-king'
import type { FoundryKingState, FoundrySide } from '@/types/boss'
import { readFoundryKing, type FoundryRig } from './foundry-rig'

interface FireProps {
  fire: THREE.Texture
  smoke: THREE.Texture
}

/** Fire that rides on the hull: the working fire chamber, the belly furnace, breaches and the open hatch. */
export function FoundryFire({ rig, fire, smoke }: FireProps & { rig: FoundryRig }) {
  const chamber = useMemo(() => skinPoint(rig, rigPoint(R.chamberFire), CHAMBER_PROUD), [rig])
  const belly = useMemo(() => rigPoint(R.furnaceGlow), [])
  const breaches = useMemo(() => SIDES.map(side => {
    const { bearing, height } = K.plates[side]
    const radius = rig.hullRadius(bearing, height) + 0.35
    return { side, position: [Math.sin(bearing) * radius, height, Math.cos(bearing) * radius] as Triple }
  }), [rig])

  return (
    <>
      {/* Fire chamber: something is always being forged in there. */}
      <Plume texture={fire} additive count={5} size={[1.5, 0.6]} rise={0.9} spread={0.35} rate={1.5}
        position={chamber} strength={boss => boss.dead ? 0 : 0.85} />
      <Plume texture={fire} additive count={9} size={[0.16, 0.05]} rise={2.6} spread={0.9} rate={0.8}
        position={chamber} strength={boss => boss.dead ? 0 : 1} />
      <FireLight position={chamber} color="#ff7a2c" distance={11}
        power={(boss, time) => boss.dead ? 0 : 16 + Math.sin(time * 17) * 4 + Math.sin(time * 6.3) * 4} />

      {/* Belly furnace lights the ground between the legs. */}
      <Plume texture={fire} additive count={4} size={[1.8, 0.9]} rise={0.5} spread={0.5} rate={1.1}
        position={[belly[0], belly[1] + 0.5, belly[2]]} strength={boss => boss.dead ? 0 : 0.6} />
      <FireLight position={[belly[0], 0.9, belly[2]]} color="#ff5a1a" distance={9}
        power={(boss, time) => boss.dead ? 0 : 12 + Math.sin(time * 11) * 4} />

      {breaches.map(({ side, position }) => (
        <group key={side} position={position}>
          <Plume texture={fire} additive count={4} size={[1.3, 0.5]} rise={1.5} spread={0.3} rate={1.3}
            strength={boss => boss.plates[side].breached && !boss.dead ? 0.8 : 0} />
          <Plume texture={smoke} color="#3b342f" count={5} size={[1, 3.2]} rise={5} spread={0.8} rate={0.45}
            strength={boss => boss.plates[side].breached && !boss.dead ? 0.6 : 0} />
        </group>
      ))}

      {/* Furnace hatch under the sofa: the one way in. */}
      <group position={K.hatch}>
        <HatchGlow />
        <Plume texture={fire} additive count={7} size={[2.2, 0.8]} rise={3.4} spread={0.6} rate={1.2}
          strength={boss => boss.furnaceOpen > 0 ? 1 : 0} />
        <FireLight position={[0, 1, 0]} color="#ffb04a" distance={16}
          power={(boss, time) => boss.furnaceOpen > 0 ? 55 + Math.sin(time * 13) * 12 : 0} />
      </group>
    </>
  )
}

/** Fire and smoke that leave the machine: the chimney's breath, its idle smoke, and the wreck burning. */
export function FoundryBreath({ fire, smoke }: FireProps) {
  const flames = useRef<THREE.Sprite[]>([])
  const muzzle = useRef<THREE.Sprite>(null)
  const light = useRef<THREE.PointLight>(null)

  useFrame(({ clock }) => {
    const boss = readFoundryKing()
    if (!boss || !muzzle.current || !light.current) return

    const time = clock.elapsedTime
    const { origin, direction } = foundryBreathRay(boss)
    const venting = boss.breath.phase === 'vent' && !boss.dead
    const aiming = boss.breath.phase === 'aim' && !boss.dead
    // While he aims, a thin shimmer shows where the column is about to go.
    const charge = aiming ? 1 - boss.breath.ticks / K.breath.aimTicks : 0
    const reach = venting ? foundryBreathReach(boss) : aiming ? WARNING_REACH : 0
    const fade = venting ? Math.min(1, boss.breath.ticks / 14) : 1

    for (const [i, sprite] of flames.current.entries()) {
      sprite.visible = reach > 0
      if (!sprite.visible) continue
      const u = fract(time * (venting ? 1.7 : 0.7) + i / FLAMES)
      const along = u * reach
      const wander = venting ? 0.25 + along * 0.02 : 0.05
      sprite.position.set(
        origin.x + direction.x * along + Math.sin(i * 12.9 + time * 5) * wander,
        origin.y + direction.y * along + Math.cos(i * 7.3 + time * 4) * wander,
        origin.z + direction.z * along + Math.sin(i * 4.1 + time * 6) * wander,
      )
      const width = venting ? (K.breath.radius + along * K.breath.spread) * 2.7 : 0.5 + charge * 0.7
      sprite.scale.set(width, width, 1)
      sprite.material.opacity = venting ? Math.min(1, (1 - u) * 1.8 + 0.15) * fade : 0.1 + charge * 0.3
      sprite.material.rotation = i * 2.4 + time * 1.5
    }

    const glow = venting ? 3.6 * fade : charge * 3
    muzzle.current.visible = glow > 0.05
    muzzle.current.position.set(origin.x, origin.y, origin.z)
    muzzle.current.scale.set(glow, glow, 1)
    light.current.position.set(origin.x, origin.y, origin.z)
    light.current.intensity = venting ? (70 + Math.sin(time * 19) * 15) * fade : charge * 30
  })

  return (
    <>
      {Array.from({ length: FLAMES }, (_, i) => (
        <sprite key={i} ref={node => { if (node) flames.current[i] = node }} visible={false} renderOrder={2}>
          <spriteMaterial map={fire} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
      <sprite ref={muzzle} visible={false} renderOrder={3}>
        <spriteMaterial map={smoke} color="#ffd9a0" transparent depthWrite={false}
          blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <pointLight ref={light} color="#ff8a30" intensity={0} distance={30} decay={1.6} />

      <Plume texture={smoke} color="#4a433d" count={6} size={[0.9, 3.4]} rise={7} spread={1.1} rate={0.32}
        follow={(boss, target) => target.copy(foundryBreathRay(boss).origin)}
        strength={boss => boss.dead ? 0 : boss.breath.phase === 'vent' ? 0 : 0.45} />
      <Plume texture={smoke} color="#2c2724" count={10} size={[3.5, 10]} rise={16} spread={3} rate={0.22}
        follow={(boss, target) => target.set(boss.position.x, 1.5, boss.position.z)}
        strength={boss => boss.dead ? 0.85 : boss.dying > 0 ? 0.5 : 0} />
      <Plume texture={fire} additive count={8} size={[3.2, 1.2]} rise={4.5} spread={1.6} rate={0.9}
        follow={(boss, target) => target.set(boss.position.x, 1.2, boss.position.z)}
        strength={boss => boss.dead ? 0.9 : boss.dying > 0 ? 1 - boss.dying / K.deathTicks : 0} />
    </>
  )
}

interface PlumeProps {
  texture: THREE.Texture
  count: number
  color?: string
  additive?: boolean
  /** Width of a puff when it is born and when it fades (m). */
  size: [number, number]
  /** Height a puff gains and how far it drifts sideways over its life (m). */
  rise: number
  spread: number
  /** Lives per second. */
  rate: number
  position?: Triple
  /** Strength this frame, 0..1. Zero hides the plume. */
  strength: (boss: FoundryKingState) => number
  /** Moves the plume each frame, for sources that are not fixed to their parent. */
  follow?: (boss: FoundryKingState, target: THREE.Vector3) => void
}

/** A loop of puffs rising from one point: flame when additive, smoke otherwise. */
function Plume({ texture, count, color, additive = false, size, rise, spread, rate, position, strength, follow }: PlumeProps) {
  const group = useRef<THREE.Group>(null)
  const puffs = useRef<THREE.Sprite[]>([])

  useFrame(({ clock }) => {
    const boss = readFoundryKing()
    if (!boss || !group.current) return

    const power = strength(boss)
    group.current.visible = power > 0.01
    if (!group.current.visible) return
    follow?.(boss, group.current.position)

    for (const [i, puff] of puffs.current.entries()) {
      const u = fract(clock.elapsedTime * rate + i / count + Math.sin(i * 91.7) * 0.5)
      const angle = i * GOLDEN_ANGLE
      puff.position.set(Math.cos(angle) * spread * u, rise * u, Math.sin(angle) * spread * u)
      const width = size[0] + (size[1] - size[0]) * u
      puff.scale.set(width, width, 1)
      puff.material.opacity = Math.sin(Math.PI * u) * power
      puff.material.rotation = angle + u * (i % 2 ? 1 : -1)
    }
  })

  return (
    <group ref={group} position={position} visible={false}>
      {Array.from({ length: count }, (_, i) => (
        <sprite key={i} ref={node => { if (node) puffs.current[i] = node }} renderOrder={additive ? 2 : 1}>
          <spriteMaterial map={texture} color={color} transparent depthWrite={false} opacity={0}
            blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} toneMapped={!additive} />
        </sprite>
      ))}
    </group>
  )
}

interface FireLightProps {
  position: Triple
  color: string
  distance: number
  power: (boss: FoundryKingState, time: number) => number
}

/** Always mounted, so the scene's light count never changes mid-fight. */
function FireLight({ position, color, distance, power }: FireLightProps) {
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const boss = readFoundryKing()
    if (boss && light.current) light.current.intensity = power(boss, clock.elapsedTime)
  })
  return <pointLight ref={light} position={position} color={color} intensity={0} distance={distance} decay={1.6} />
}

function HatchGlow() {
  const disc = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }) => {
    const boss = readFoundryKing()
    if (!boss || !disc.current || !glow.current) return
    disc.current.visible = boss.furnaceOpen > 0
    glow.current.opacity = 0.75 + Math.sin(clock.elapsedTime * 10) * 0.2
  })
  return (
    <mesh ref={disc} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]} visible={false} renderOrder={2}>
      <circleGeometry args={[K.hatchRadius * 0.7, 20]} />
      <meshBasicMaterial ref={glow} color="#ffb44d" transparent depthWrite={false}
        blending={THREE.AdditiveBlending} toneMapped={false} />
    </mesh>
  )
}

function fract(value: number) {
  return value - Math.floor(value)
}

/** A point inside the hull moved out along its bearing until it stands proud of the skin. */
function skinPoint(rig: FoundryRig, [x, y, z]: Triple, proud: number): Triple {
  const bearing = Math.atan2(x, z)
  const radius = Math.max(Math.hypot(x, z), rig.hullRadius(bearing, y) + proud)
  return [Math.sin(bearing) * radius, y, Math.cos(bearing) * radius]
}

type Triple = [number, number, number]

const SIDES: FoundrySide[] = ['bell', 'chimney']
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
/** How far the chamber fire stands off the hull skin (m). */
const CHAMBER_PROUD = -0.25
const FLAMES = 22
/** Length of the warning shimmer while the chimney takes aim (m). */
const WARNING_REACH = 24
