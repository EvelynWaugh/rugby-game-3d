import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { MuzzleFlash } from '@/components/fx/muzzle-flash'
import { PigAnimatedModel } from '@/components/models/pig-animated-model'
import { ThiefPig } from '@/components/models/thief-pig'
import { StaticModel } from '@/components/models/static-model'
import { HAZARD_MODELS, PATROL_MUZZLE, type PigAnimKey } from '@/constants/models'
import type { Soldier } from '@/types/game'
import { useGameStore } from '@/stores/use-game-store'

interface PigUnitProps {
  soldierId: string
  tint?: string
}

function pickAnimKey(soldier: Soldier): PigAnimKey {
  if (soldier.dead) {
    return soldier.deathVariant === 'shot' ? 'deathShot' : 'deathAbdominal'
  }
  if (soldier.behavior === 'shoot') return 'shoot'
  if (soldier.behavior === 'catch') return 'catch'
  if (soldier.behavior === 'flee') return 'run'
  if (soldier.behavior === 'aim') return 'aim'
  return 'walkGun'
}

function showWeapon(soldier: Soldier, animKey: PigAnimKey) {
  if (soldier.dead || soldier.weaponDropped) return false
  return animKey === 'aim' || animKey === 'shoot'
}

function PlaceholderPig({ tint = '#f4a6b8' }: { tint?: string }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.9, 0]}>
        <capsuleGeometry args={[0.25, 0.7, 4, 8]} />
        <meshStandardMaterial color={tint} />
      </mesh>
      <mesh castShadow position={[0, 1.55, 0.15]}>
        <sphereGeometry args={[0.2, 12, 12]} />
        <meshStandardMaterial color={tint} />
      </mesh>
    </group>
  )
}

export function PigUnit({ soldierId, tint }: PigUnitProps) {
  const groupRef = useRef<Group>(null)
  const facingRef = useRef(0)

  useFrame(() => {
    const soldier = useGameStore.getState().soldiers.find((s) => s.id === soldierId)
    if (!soldier || !groupRef.current) return

    groupRef.current.position.set(soldier.position.x, soldier.position.y, soldier.position.z)

    if (soldier.dead) {
      groupRef.current.rotation.y = facingRef.current
      return
    }

    const faceDrone =
      soldier.behavior === 'aim' ||
      soldier.behavior === 'shoot' ||
      soldier.behavior === 'catch'
    const moveSpeed = Math.hypot(soldier.velocity.x, soldier.velocity.z)

    if (faceDrone) {
      const drone = useGameStore.getState().drone
      if (drone) {
        const dx = drone.position.x - soldier.position.x
        const dz = drone.position.z - soldier.position.z
        facingRef.current = Math.atan2(dx, dz)
      }
    } else if (soldier.thiefRole === 'digger' && moveSpeed < 0.001) {
      facingRef.current = 0
    } else if (moveSpeed > 0.002) {
      facingRef.current = Math.atan2(soldier.velocity.x, soldier.velocity.z)
    }

    groupRef.current.rotation.y = facingRef.current
  })

  const soldier = useGameStore((s) => s.soldiers.find((x) => x.id === soldierId))
  if (!soldier || soldier.visible === false) return null

  const animKey = pickAnimKey(soldier)

  return (
    <group ref={groupRef}>
      {soldier.thiefRole ? (
        <ThiefPig role={soldier.thiefRole} soldier={soldier} />
      ) : soldier.patrol ? (
        <group rotation={[0, Math.PI / 2, 0]}>
          <StaticModel {...HAZARD_MODELS.patrol} ground rotation={[0, 0, soldier.dead ? Math.PI / 2 : 0]} />
          {!soldier.dead && (
            <group position={PATROL_MUZZLE} rotation={[0, -Math.PI / 2, 0]}>
              <MuzzleFlash firedAt={soldier.lastShotFrame} />
            </group>
          )}
        </group>
      ) : (
        <PigAnimatedModel
          animKey={animKey}
          firedAt={soldier.lastShotFrame}
          showWeapon={showWeapon(soldier, animKey)}
          fallback={<PlaceholderPig tint={tint} />}
        />
      )}
    </group>
  )
}

export function PigSoldier({ soldier }: { soldier: Soldier }) {
  return <PigUnit soldierId={soldier.id} tint="#f4a6b8" />
}

export function RedSoldier({ soldier }: { soldier: Soldier }) {
  return <PigUnit soldierId={soldier.id} tint="#cc3333" />
}
