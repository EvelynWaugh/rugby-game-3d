import type { CatmullRomCurve3 } from 'three'
import type { BossBlast, BossHudInfo, BossState } from '@/types/boss'
import type { DifficultyKey, Drone, Munition, Vec3 } from '@/types/game'

export interface BossSpawnContext {
  curve: CatmullRomCurve3
  difficulty: DifficultyKey
}

export interface BossTickContext {
  drone: Drone
  frame: number
  difficulty: DifficultyKey
}

export interface BossStrike extends Vec3 {
  /** The ball burst on the boss itself, not on the ground beside it. */
  direct: boolean
}

export interface BossStrikeResult {
  scoreDelta: number
  shake: number
}

export interface BossTickResult {
  /** Visual bursts only. They do not damage anything. */
  blasts: BossBlast[]
  scoreDelta: number
  droneDamage: number
  droneHit: number
  shake: number
}

/** Pure rules for one boss. Each function mutates the boss state it is given. */
export interface BossSystem<S extends BossState = BossState> {
  create(ctx: BossSpawnContext): S
  /** Balls that hit the boss before the ground. Marks them done and returns where they burst. */
  intercept(boss: S, munitions: Munition[]): Vec3[]
  strike(boss: S, strike: BossStrike, ctx: BossTickContext): BossStrikeResult
  update(boss: S, ctx: BossTickContext): BossTickResult
  hud(boss: S, frame: number): BossHudInfo
}
