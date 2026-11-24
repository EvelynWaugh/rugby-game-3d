import { MAP, PIG_RUN_SPEED, PIG_WALK_SPEED } from '@/constants/game'
import type { Drone, Soldier, ThiefRole } from '@/types/game'
import { clamp } from '@/utils/math'

// The broken front of the house opens west onto the road at the valley midpoint.
export const THIEF_HOUSE_POSITION: [number, number, number] = [32, 0, -168]
const digger = { role: 'digger', offsetX: -5.7, offsetZ: 4.4 } as const
export const THIEF_DIG_PILE: [number, number, number] = [
  THIEF_HOUSE_POSITION[0] + digger.offsetX, -0.12, THIEF_HOUSE_POSITION[2] + digger.offsetZ + 0.65,
]
export const THIEF_JOBS = [
  { role: 'toilet', offsetX: -4.8, offsetZ: 0.7 },
  { role: 'washer', offsetX: -6.4, offsetZ: -1.7 },
  digger,
  { role: 'walker', offsetX: -8, offsetZ: -4.5 },
] as const satisfies ReadonlyArray<{ role: ThiefRole; offsetX: number; offsetZ: number }>

export function steerThief(s: Soldier, drone: Drone, frame: number) {
  const dx = s.position.x - drone.position.x
  const dz = s.position.z - drone.position.z
  const distance = Math.hypot(dx, drone.position.y - s.position.y, dz)
  const sightRange = s.behavior === 'flee' ? 25 : 18
  if (s.cowardly && distance < sightRange) {
    s.behavior = 'flee'
    // Run along the frontage if the direct escape route leads into the ruin.
    const towardHouse = s.position.x >= THIEF_HOUSE_POSITION[0] - 6 && dx > 0
    const awayX = towardHouse ? 0 : dx
    const awayZ = Math.abs(dz) < 0.01 ? 1 : dz
    const length = Math.hypot(awayX, awayZ)
    s.velocity.x = clamp(PIG_RUN_SPEED * awayX / length, MAP.minX - s.position.x, MAP.maxX - s.position.x)
    s.velocity.z = clamp(PIG_RUN_SPEED * awayZ / length, MAP.minZ - s.position.z, MAP.maxZ - s.position.z)
    return
  }

  s.behavior = 'biped'
  // Each lane runs from the ruin into the yard and back.
  const phase = (frame + (s.thiefRole === 'washer' ? 110 : 0)) % 600
  const travel = s.thiefRole === 'digger' ? 0 : Math.min(phase, 600 - phase) * 0.022
  const toX = s.spawnPosition.x - travel - s.position.x
  const toZ = s.spawnPosition.z - s.position.z
  const step = Math.min(1, PIG_WALK_SPEED / (Math.hypot(toX, toZ) || 1))
  s.velocity.x = toX * step
  s.velocity.z = toZ * step
}
