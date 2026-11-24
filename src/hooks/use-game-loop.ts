import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { InputState } from '@/types/game'
import { useGameStore } from '@/stores/use-game-store'
import { advanceAftermath, stepGame } from '@/systems/step-game'

const TICK = 1 / 60

export function useGameLoop(readInput: () => InputState) {
  const remainder = useRef(0)
  useFrame((_, delta) => {
    const current = useGameStore.getState()
    if (current.gameState === 'aftermath') {
      remainder.current = 0
      useGameStore.setState(advanceAftermath(current, delta / TICK))
      return
    }
    if (current.gameState !== 'playing') {
      remainder.current = 0
      return
    }
    remainder.current += Math.min(delta, 0.1)
    if (remainder.current < TICK) return
    let state = current
    while (remainder.current >= TICK && state.gameState === 'playing') {
      state = { ...state, ...stepGame(state, readInput()) }
      remainder.current -= TICK
    }
    useGameStore.setState(state)
  }, -1)
}
