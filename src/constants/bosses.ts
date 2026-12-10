import { publicUrl } from '@/lib/public-url'
import type { BossId, BossInfo } from '@/types/boss'

/**
 * Every boss that can take the final sector.
 * To add one: extend `BossState` in `src/types/boss.ts`, add its entry here,
 * its rules in `src/systems/bosses/` and its view in `src/components/bosses/`.
 */
export const BOSSES: Record<BossId, BossInfo> = {
  'foundry-king': {
    id: 'foundry-king',
    name: 'THE FOUNDRY KING',
    tagline: 'The boar who spends soldiers to stay alive',
    model: publicUrl('/models/bosses/boss-1.glb'),
    brief: 'Breach both flanks before his mechanics patch the first, then drop a ball into the open furnace.',
  },
}

export const BOSS_IDS = Object.keys(BOSSES) as BossId[]

/** Where on the sector road every boss stands, and the ground kept clear of scenery around it. */
export const BOSS_ARENA = { pathT: 0.14, radius: 15, clearing: 23 }

/** Boss that guards the final sector when nothing else is chosen. */
export const DEFAULT_BOSS_ID: BossId = 'foundry-king'

export function isBossId(value: string | null): value is BossId {
  return value !== null && value in BOSSES
}

/** `?boss=<id>` picks the boss for this page load. */
export function resolveBossId(): BossId {
  const requested = new URLSearchParams(window.location.search).get('boss')
  return isBossId(requested) ? requested : DEFAULT_BOSS_ID
}
