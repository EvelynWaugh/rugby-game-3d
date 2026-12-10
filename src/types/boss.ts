import type { Vec3 } from '@/types/game'

/** The two armored flanks of the Foundry King, named after what you see from above. */
export type FoundrySide = 'bell' | 'chimney'

export interface FoundryPlate {
  breached: boolean
  /** Ticks until the mechanics finish the patch. */
  repair: number
  repairTotal: number
  /** A patch plate has been fitted at least once. */
  fresh: boolean
  slamFrame: number
  blownFrame: number
}

export type FoundryWorkerPhase = 'climb' | 'work' | 'fall' | 'dead' | 'flat'
export type FoundryStation = FoundrySide | 'chamber'

export interface FoundryWorker {
  id: string
  /** Index of the pooled skinned mesh that draws this worker. */
  pool: number
  station: FoundryStation
  /** Slot on the hull: bearing from the nose toward the chimney side (rad), height above ground (m). */
  bearing: number
  height: number
  phase: FoundryWorkerPhase
  ticks: number
  /** Work ticks before the machine shakes him off. */
  shift: number
  /** World pose, valid once he leaves the hull. */
  position: Vec3
  velocity: Vec3
  yaw: number
  /** Leg that will come down on him, or -1. */
  leg: number
}

export interface FoundryStomp {
  leg: number
  workerId: string
  ticks: number
}

export interface FoundryBreath {
  phase: 'idle' | 'aim' | 'vent'
  ticks: number
  cooldown: number
  /** Chimney heading relative to the nose (rad) and elevation above the horizon (rad). */
  yaw: number
  elevation: number
}

export interface BossCallout {
  text: string
  until: number
}

/** Fields the game loop reads on every boss, whatever its rules are. */
export interface BossBase {
  id: string
  position: Vec3
  yaw: number
  hp: number
  maxhp: number
  /** Ticks left in the death sequence. The level is won once `dead` is set. */
  dying: number
  dead: boolean
}

export interface FoundryKingState extends BossBase {
  kind: 'foundry-king'
  home: Vec3
  waypoint: { x: number; z: number }
  /** Ground speed this tick (m/tick) and yaw rate (rad/tick). */
  speed: number
  turn: number
  /** Walk cycle phase (rad), advanced by distance covered. `hp` counts furnace hits left. */
  gait: number
  plates: Record<FoundrySide, FoundryPlate>
  /** Ticks the furnace hatch stays open. */
  furnaceOpen: number
  furnaceTotal: number
  stagger: number
  invulnerable: number
  ramCool: number
  breath: FoundryBreath
  /** Ticks the king keeps ringing. */
  bell: number
  workers: FoundryWorker[]
  spawnCool: number
  stomps: FoundryStomp[]
  callout: BossCallout | null
}

/** Add each new boss state to this union. The registries are keyed by `kind`. */
export type BossState = FoundryKingState
export type BossId = BossState['kind']

export interface BossInfo {
  id: BossId
  name: string
  tagline: string
  model: string
  brief: string
}

export interface BossGauge {
  label: string
  text: string
  /** 0..1 fill. */
  value: number
  tone: 'ok' | 'warn' | 'danger'
}

/** Boss-agnostic HUD description, produced by each boss system. */
export interface BossHudInfo {
  name: string
  pips: number
  pipsMax: number
  pipsLabel: string
  gauges: BossGauge[]
  alert: { text: string; value: number } | null
  callout: string | null
}

export interface BossBlast {
  x: number
  y: number
  z: number
  kind: 'munition' | 'ram' | 'crash'
}
