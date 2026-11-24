import { useLayoutEffect, useRef } from 'react'
import type { InputState } from '@/types/game'

const altitudeKeys = new Set(['r', 'f', 'pageup', 'pagedown'])

function flightKey(event: KeyboardEvent) {
  if (event.code === 'KeyR') return 'r'
  if (event.code === 'KeyF') return 'f'
  return event.key.toLowerCase()
}

export function useKeyboardInput(playing: boolean) {
  const held = useRef(new Set<string>()).current
  const altitudePresses = useRef(new Set<string>()).current

  useLayoutEffect(() => {
    if (!playing) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const key = flightKey(event)
      if (altitudeKeys.has(key)) {
        event.preventDefault()
        if (!held.has(key)) altitudePresses.add(key)
      } else if (key.startsWith('arrow') || key === ' ') {
        event.preventDefault()
      }
      held.add(key)
    }

    function onKeyUp(event: KeyboardEvent) {
      held.delete(flightKey(event))
    }

    function clearKeys() {
      held.clear()
      altitudePresses.clear()
    }

    function onVisibilityChange() {
      if (document.hidden) clearKeys()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clearKeys)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearKeys()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clearKeys)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [playing, held, altitudePresses])

  function readInput(): InputState {
    // A quick tap can start and finish between two simulation ticks.
    const up = held.has('r') || held.has('pageup') || altitudePresses.has('r') || altitudePresses.has('pageup')
    const down = held.has('f') || held.has('pagedown') || altitudePresses.has('f') || altitudePresses.has('pagedown')
    altitudePresses.clear()
    return {
      forward: Number(held.has('w') || held.has('arrowup')) - Number(held.has('s') || held.has('arrowdown')),
      lateral: 0,
      altitude: Number(up) - Number(down),
      yaw: Number(held.has('d') || held.has('arrowright')) - Number(held.has('a') || held.has('arrowleft')),
      drop: held.has(' '),
    }
  }

  return readInput
}
