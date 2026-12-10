import { lazy, Suspense, useEffect } from 'react'
import { useGLTF } from '@react-three/drei'
import { BOSSES } from '@/constants/bosses'
import { DIFFICULTY_KEYS } from '@/constants/difficulty'
import { DifficultyMenu } from '@/components/ui/difficulty-menu'
import { GameOver } from '@/components/ui/game-over'
import { Hud } from '@/components/ui/hud'
import { LevelClear } from '@/components/ui/level-clear'
import { LoadingScreen } from '@/components/ui/loading-screen'
import { START_OPTIONS, StartMenu } from '@/components/ui/start-menu'
import { useModelPreload } from '@/hooks/use-model-preload'
import { useKeyboardInput } from '@/hooks/use-keyboard-input'
import { ModelErrorBoundary } from '@/components/models/model-error-boundary'
import { PreloadModel } from '@/components/models/preload-model'
import { useGameStore } from '@/stores/use-game-store'

const GameScene = lazy(() =>
  import('@/scenes/game-scene').then((mod) => ({ default: mod.GameScene })),
)

export function GameShell() {
  const assets = useModelPreload()
  const gameState = useGameStore((s) => s.gameState)
  const readInput = useKeyboardInput(gameState === 'playing')
  const diffSel = useGameStore((s) => s.diffSel)
  const startSel = useGameStore((s) => s.startSel)
  const score = useGameStore((s) => s.score)
  const levelData = useGameStore((s) => s.levelData)
  const setDiffSel = useGameStore((s) => s.setDiffSel)
  const setStartSel = useGameStore((s) => s.setStartSel)
  const setDifficulty = useGameStore((s) => s.setDifficulty)
  const startGame = useGameStore((s) => s.startGame)
  const startBossGame = useGameStore((s) => s.startBossGame)
  const retryLevel = useGameStore(s => s.retryLevel)
  const level = useGameStore(s => s.level)
  const resetGame = useGameStore((s) => s.resetGame)
  const bossRoundOnly = useGameStore((s) => s.bossRoundOnly)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.repeat || !assets.ready) return

      const state = useGameStore.getState()

      if (state.gameState === 'difficulty') {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
          setDiffSel((state.diffSel + 2) % 3)
        }
        if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
          setDiffSel((state.diffSel + 1) % 3)
        }
        if (e.key === ' ' || e.key === 'Enter') {
          setDifficulty(DIFFICULTY_KEYS[state.diffSel])
          if (state.bossRoundOnly) startBossGame()
          else startGame()
        }
      } else if (state.gameState === 'start') {
        const count = START_OPTIONS.length
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') setStartSel((state.startSel + count - 1) % count)
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') setStartSel((state.startSel + 1) % count)
        // B jumps to the boss this page was opened with (`?boss=`), or the last one fought.
        if (e.key.toLowerCase() === 'b' || e.key.toLowerCase() === 'l')
          confirmStart(Math.max(1, START_OPTIONS.findIndex(option => option.bossId === state.bossId)))
        if (e.key === ' ' || e.key === 'Enter') confirmStart(state.startSel)
      } else if (state.gameState === 'levelclear' && (e.key === ' ' || e.key === 'Enter')) {
        state.nextLevel()
      } else if ((state.gameState === 'gameover' || state.gameState === 'victory') && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        if (state.gameState === 'victory') resetGame()
        else state.retryLevel()
      } else if (state.gameState === 'playing' && e.code === 'KeyV') {
        state.patch({ downView: !state.downView })
      } else if (state.gameState === 'playing' && e.key === ' ') {
        e.preventDefault()
        useGameStore.getState().queueDrop()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    assets.ready,
    setDiffSel,
    setDifficulty,
    setStartSel,
    startGame,
    startBossGame,
    resetGame,
  ])

  if (!assets.ready) {
    return (
      <div className="relative h-full w-full overflow-hidden">
        <ModelErrorBoundary key={assets.attempt} fallback={null}
          onError={() => assets.setError(`Failed to load ${assets.item}`)}>
          <Suspense fallback={null}>
            <PreloadModel path={assets.path} onLoaded={assets.onLoaded} />
          </Suspense>
        </ModelErrorBoundary>
        <LoadingScreen
          progress={assets.progress}
          loaded={assets.loaded}
          total={assets.total}
          item={assets.item}
          error={assets.error}
          onRetry={assets.retry}
        />
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Suspense fallback={null}>
        <GameScene readInput={readInput} />
      </Suspense>
      <Hud />

      {gameState === 'start' && (
        <StartMenu
          startSel={startSel}
          onSelectChange={setStartSel}
          onContinue={() => confirmStart(startSel)}
        />
      )}

      {gameState === 'difficulty' && (
        <DifficultyMenu
          diffSel={diffSel}
          onSelectChange={setDiffSel}
          onDeploy={() => {
            setDifficulty(DIFFICULTY_KEYS[diffSel])
            if (bossRoundOnly) startBossGame()
            else startGame()
          }}
        />
      )}

      {gameState === 'levelclear' && levelData && (
        <LevelClear
          levelName={levelData.name}
          clearMessage={levelData.clear}
          score={score}
          onContinue={useGameStore.getState().nextLevel}
        />
      )}

      {(gameState === 'gameover' || gameState === 'victory') && (
        <GameOver
          score={score}
          victory={gameState === 'victory'}
          level={level}
          onRestart={gameState === 'victory' ? resetGame : retryLevel}
        />
      )}
    </div>
  )
}

/** Leave the start menu with the chosen entry: the campaign, or straight to one boss. */
function confirmStart(sel: number) {
  const option = START_OPTIONS[sel] ?? START_OPTIONS[0]
  const state = useGameStore.getState()
  if (option.bossId) state.setBossId(option.bossId)
  // The campaign reaches a boss too, so fetch the chosen model while the player picks a difficulty.
  useGLTF.preload(BOSSES[option.bossId ?? state.bossId].model)
  state.patch({ startSel: sel, bossRoundOnly: option.bossId !== null, gameState: 'difficulty' })
}
