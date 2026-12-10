import { Suspense, type ComponentType } from 'react'
import { FoundryKing } from '@/components/bosses/foundry-king/foundry-king'
import { ModelErrorBoundary } from '@/components/models/model-error-boundary'
import { useGameStore } from '@/stores/use-game-store'
import type { BossId } from '@/types/boss'

/** Draws whichever boss holds the sector. Each view reads its own state from the store. */
export function Boss() {
  const kind = useGameStore(s => s.boss?.kind)
  if (!kind) return null

  const View = BOSS_VIEWS[kind]
  return (
    <ModelErrorBoundary fallback={null} onError={error => console.error(`Boss view "${kind}" failed`, error)}>
      <Suspense fallback={null}>
        <View />
      </Suspense>
    </ModelErrorBoundary>
  )
}

/** One view per boss, keyed like `BOSSES` and the rule systems. */
const BOSS_VIEWS: Record<BossId, ComponentType> = {
  'foundry-king': FoundryKing,
}
