import type { BossSpawnContext, BossSystem } from '@/systems/bosses/boss-system'
import { foundryKingSystem } from '@/systems/bosses/foundry-king'
import type { BossId, BossState } from '@/types/boss'

/** One rule set per boss, keyed by `BossState['kind']`. */
const BOSS_SYSTEMS: { [Id in BossId]: BossSystem<Extract<BossState, { kind: Id }>> } = {
  'foundry-king': foundryKingSystem,
}

export function bossSystem(id: BossId) {
  return BOSS_SYSTEMS[id] as unknown as BossSystem
}

export function spawnBoss(id: BossId, ctx: BossSpawnContext): BossState {
  return bossSystem(id).create(ctx)
}
