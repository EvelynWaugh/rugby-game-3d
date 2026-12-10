import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FOUNDRY_KING as K } from '@/constants/foundry-king'
import { useGameStore } from '@/stores/use-game-store'
import type { FoundrySide } from '@/types/boss'
import { readFoundryKing, type FoundryRig } from './foundry-rig'

/** The armor on both flanks: the scar a ball leaves, the plate blown off, and the fresh one slammed over it. */
export function FoundryPlates({ rig }: { rig: FoundryRig }) {
  return SIDES.map(side => <FlankPlate key={side} side={side} rig={rig} />)
}

function FlankPlate({ side, rig }: { side: FoundrySide; rig: FoundryRig }) {
  const { bearing, height } = K.plates[side]
  const radius = useMemo(() => rig.hullRadius(bearing, height) + 0.1, [rig, bearing, height])

  const scar = useRef<THREE.Group>(null)
  const ember = useRef<THREE.MeshBasicMaterial>(null)
  const hinge = useRef<THREE.Group>(null)
  const steel = useRef<THREE.MeshStandardMaterial>(null)
  const scrap = useRef<THREE.Mesh>(null)

  useFrame(({ clock }) => {
    const boss = readFoundryKing()
    if (!boss || !scar.current || !hinge.current || !scrap.current) return

    const frame = useGameStore.getState().frame
    const plate = boss.plates[side]
    const sinceBlown = frame - plate.blownFrame
    const sinceSlam = frame - plate.slamFrame
    const gone = boss.dead

    scar.current.visible = plate.breached && !gone
    if (ember.current) ember.current.opacity = 0.55 + Math.sin(clock.elapsedTime * 9 + bearing) * 0.25

    // The old plate spins away from the blast.
    scrap.current.visible = sinceBlown >= 0 && sinceBlown < SCRAP_FRAMES
    if (scrap.current.visible) {
      scrap.current.position.set(sinceBlown * 0.02, sinceBlown * 0.07 - sinceBlown * sinceBlown * 0.0034, 0.3 + sinceBlown * 0.11)
      scrap.current.rotation.set(sinceBlown * 0.23, sinceBlown * 0.11, 0)
    }

    // The fresh plate hangs open over the crew, creeps down as they work, then drops shut on them.
    hinge.current.visible = !gone && (plate.breached ? sinceBlown > 24 : plate.fresh)
    const progress = plate.breached ? 1 - plate.repair / plate.repairTotal : 1
    const held = OPEN_ANGLE - progress * 0.5 + Math.sin(clock.elapsedTime * 5 + bearing) * 0.025
    const slam = clamp01(sinceSlam / SLAM_FRAMES)
    hinge.current.rotation.x = plate.breached ? -held : -(OPEN_ANGLE - 0.5) * (1 - slam) * (1 - slam)
    if (steel.current) steel.current.emissiveIntensity = plate.breached ? 0 : Math.max(0, 1 - sinceSlam / 26) * 1.6
  })

  return (
    <group
      position={[Math.sin(bearing) * radius, height, Math.cos(bearing) * radius]}
      rotation={[0, bearing, 0]}
    >
      <group ref={scar} visible={false}>
        <mesh>
          <circleGeometry args={[0.8, 9]} />
          <meshBasicMaterial color="#120a07" />
        </mesh>
        <mesh position={[0, 0, 0.02]}>
          <ringGeometry args={[0.58, 0.86, 9]} />
          <meshBasicMaterial ref={ember} color="#ff6a1c" transparent depthWrite={false}
            blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>

      <group ref={hinge} position={[0, PLATE_HEIGHT / 2, 0.12]} visible={false}>
        <mesh position={[0, -PLATE_HEIGHT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[PLATE_WIDTH, PLATE_HEIGHT, 0.14]} />
          <meshStandardMaterial ref={steel} color="#575049" emissive="#ff7a2a" emissiveIntensity={0}
            metalness={0.55} roughness={0.6} />
        </mesh>
        {/* Two straps and a row of rivets, so it reads as a patch bolted over the hole. */}
        {STRAPS.map(y => (
          <mesh key={y} position={[0, y - PLATE_HEIGHT / 2, 0.08]} castShadow>
            <boxGeometry args={[PLATE_WIDTH + 0.16, 0.2, 0.08]} />
            <meshStandardMaterial color="#2f2a26" metalness={0.5} roughness={0.7} />
          </mesh>
        ))}
        {RIVETS.map(([x, y]) => (
          <mesh key={`${x}:${y}`} position={[x, y - PLATE_HEIGHT / 2, 0.13]}>
            <sphereGeometry args={[0.07, 6, 4]} />
            <meshStandardMaterial color="#b08a4a" metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
      </group>

      <mesh ref={scrap} visible={false} castShadow>
        <boxGeometry args={[PLATE_WIDTH * 0.8, PLATE_HEIGHT * 0.8, 0.1]} />
        <meshStandardMaterial color="#2b2622" metalness={0.5} roughness={0.75} />
      </mesh>
    </group>
  )
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

const SIDES: FoundrySide[] = ['bell', 'chimney']
const PLATE_WIDTH = 1.9
const PLATE_HEIGHT = 1.7
/** Hinge angle of a plate held clear of the breach (rad). */
const OPEN_ANGLE = 1.3
const SLAM_FRAMES = 7
const SCRAP_FRAMES = 60
const STRAPS = [-0.5, 0.5]
const RIVETS: [number, number][] = STRAPS.flatMap(y => [-0.8, -0.27, 0.27, 0.8].map(x => [x, y] as [number, number]))
