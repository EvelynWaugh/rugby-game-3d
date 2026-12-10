import { BOSSES, resolveBossId } from '@/constants/bosses'
import { FINAL_LEVEL, LEVELS } from '@/constants/levels'
import { spawnBoss } from '@/systems/bosses'
import { getLevelPath } from '@/systems/path-system'
import type { BossId, BossState } from '@/types/boss'
import type { DifficultyKey, Drone, GameState, LevelConfig } from '@/types/game'
import type {
  BlastMark,
  CargoNet,
  Bullet,
  EnemyDrone,
  EwTower,
  Munition,
  Particle,
  ImpactView,
  Aftermath,
  Shelter,
  Soldier,
  Wind,
} from '@/types/game'
import { makeDrone, spawnEntitiesForLevel } from '@/systems/setup-level'

export interface GameStoreState {
  gameState: GameState
  difficulty: DifficultyKey
  diffSel: number
  startSel: number
  bossRoundOnly: boolean
  /** Boss that holds the final sector this run. */
  bossId: BossId
  boss: BossState | null
  level: number
  score: number
  frame: number
  shake: number
  levelData: LevelConfig | null
  drone: Drone | null
  soldiers: Soldier[]
  shelters: Shelter[]
  enemyDrones: EnemyDrone[]
  ewTowers: EwTower[]
  munitions: Munition[]
  bullets: Bullet[]
  particles: Particle[]
  impactView: ImpactView | null
  aftermath: Aftermath | null
  entryScore: number
  cargoNets: CargoNet[]
  blastMarks: BlastMark[]
  fallenTrees: number[]
  downView: boolean
  wind: Wind
  windPhase: number
  ewActive: boolean
  inputInverted: boolean
  inputDelay: number
  levelMessage: string
  dropQueued: boolean
  resetGame: () => void
  setGameState: (state: GameState) => void
  setDifficulty: (difficulty: DifficultyKey) => void
  setDiffSel: (sel: number) => void
  setStartSel: (sel: number) => void
  setBossRoundOnly: (value: boolean) => void
  setBossId: (bossId: BossId) => void
  startGame: () => void
  startBossGame: () => void
  nextLevel: () => void
  retryLevel: () => void
  setupLevel: (level: number, score?: number) => void
  queueDrop: () => void
  patch: (partial: Partial<GameStoreState>) => void
}

const initialMenuState = {
  gameState: 'start' as GameState,
  difficulty: 'medium' as DifficultyKey,
  diffSel: 1,
  startSel: 0,
  bossRoundOnly: false,
  bossId: resolveBossId(),
  boss: null as BossState | null,
  level: 1,
  score: 0,
  frame: 0,
  shake: 0,
  levelData: null as LevelConfig | null,
  drone: null as Drone | null,
  soldiers: [] as Soldier[],
  shelters: [] as Shelter[],
  enemyDrones: [] as EnemyDrone[],
  ewTowers: [] as EwTower[],
  munitions: [] as Munition[],
  bullets: [] as Bullet[],
  particles: [] as Particle[],
  impactView: null as ImpactView | null,
  aftermath: null as Aftermath | null,
  entryScore: 0,
  cargoNets: [] as CargoNet[],
  blastMarks: [] as BlastMark[],
  fallenTrees: [] as number[],
  downView: false,
  wind: { x: 0, z: 0 },
  windPhase: 0,
  ewActive: false,
  inputInverted: false,
  inputDelay: 0,
  levelMessage: '',
  dropQueued: false,
}

export function createGameStore(set: (fn: (state: GameStoreState) => Partial<GameStoreState>) => void, get: () => GameStoreState): GameStoreState {
  return {
    ...initialMenuState,

    resetGame() {
      // The boss picked in the menu stays picked for the next run.
      set(state => ({ ...initialMenuState, bossId: state.bossId }))
    },

    setGameState(gameState) {
      set(() => ({ gameState }))
    },

    setDifficulty(difficulty) {
      set(() => ({ difficulty }))
    },

    setDiffSel(diffSel) {
      set(() => ({ diffSel }))
    },

    setStartSel(startSel) {
      set(() => ({ startSel }))
    },

    setBossRoundOnly(bossRoundOnly) {
      set(() => ({ bossRoundOnly }))
    },

    setBossId(bossId) {
      set(() => ({ bossId }))
    },

    setupLevel(level, score = get().score) {
      const levelData = LEVELS[level]
      if (!levelData) return

      const { difficulty, bossId } = get()
      const curve = getLevelPath(level)
      const drone = makeDrone(difficulty, curve, levelData.muni)
      const entities = spawnEntitiesForLevel({ level, levelData, difficulty, curve })
      const boss = levelData.boss ? spawnBoss(bossId, { curve, difficulty }) : null

      set(() => ({
        level,
        levelData,
        drone,
        boss,
        soldiers: entities.soldiers,
        shelters: entities.shelters,
        enemyDrones: entities.enemyDrones,
        ewTowers: entities.ewTowers,
        munitions: [],
        bullets: [],
        particles: [],
        impactView: null,
        aftermath: null,
        score,
        entryScore: score,
        cargoNets: [],
        blastMarks: [],
        fallenTrees: [],
        downView: false,
        wind: { x: 0, z: 0 },
        windPhase: 0,
        ewActive: false,
        frame: 0,
        shake: 0,
        dropQueued: false,
        levelMessage: boss ? BOSSES[bossId].brief : levelData.brief,
      }))
    },

    startGame() {
      const state = get()
      state.setupLevel(1, 0)
      set(() => ({ gameState: 'playing', score: 0, bossRoundOnly: false }))
    },

    startBossGame() {
      const state = get()
      state.setupLevel(FINAL_LEVEL, 0)
      set(() => ({ gameState: 'playing', score: 0 }))
    },

    retryLevel() {
      const state = get()
      if (state.gameState !== 'gameover') return
      state.setupLevel(state.level, state.entryScore)
      set(() => ({ gameState: 'playing' }))
    },

    nextLevel() {
      const state = get()
      const next = state.level + 1
      if (next > FINAL_LEVEL) {
        set(() => ({ gameState: 'victory' }))
        return
      }
      state.setupLevel(next)
      set(() => ({ gameState: 'playing' }))
    },

    queueDrop() {
      set(() => ({ dropQueued: true }))
    },

    patch(partial) {
      set(() => partial)
    },
  }
}
