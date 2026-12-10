export type GameState = 'start' | 'difficulty' | 'playing' | 'aftermath' | 'levelclear' | 'gameover' | 'victory'

export type DifficultyKey = 'low' | 'medium' | 'high'

export type WinType =
  | 'targets'
  | 'shelters85'
  | 'dronesbunkers'
  | 'ewtargets'
  | 'command'
  | 'devilmouth'
  | 'boss'

export interface DifficultyConfig {
  name: string
  battery: number
  wind: number
  ewInvert: boolean
  ewDelay: number
  enemyRate: number
  enemySpeed: number
}

export interface LevelConfig {
  name: string
  env: string
  muni: number
  wind: boolean
  drones: number
  ew: number
  patrols: number
  soldiers: number
  reds: number
  shelters: number
  /** The sector is a boss arena. Which boss is chosen in the menu, by `?boss=` or by default. */
  boss?: boolean
  win: WinType
  brief: string
  clear: string
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Drone {
  position: Vec3
  velocity: Vec3
  hp: number
  maxhp: number
  munitions: number
  hasBigBall: boolean
  hit: number
  pathT: number
  lateral: number
  altitude: number
  lateralVel: number
  altitudeVel: number
  yaw: number
  yawVel: number
  entranceTicks: number
  netTicks: number
}

export type PigBehavior = 'biped' | 'flee' | 'aim' | 'shoot' | 'catch'
export type DeathVariant = 'abdominal' | 'shot'
export type ThiefRole = 'toilet' | 'washer' | 'digger' | 'walker'

export interface Soldier {
  id: string
  position: Vec3
  spawnPosition: Vec3
  velocity: Vec3
  hp: number
  maxhp: number
  cool: number
  dead: boolean
  patrol: boolean
  thiefRole?: ThiefRole
  pig: boolean
  immune: boolean
  visible: boolean
  behavior: PigBehavior
  cowardly: boolean
  catcher: boolean
  weaponDropped: boolean
  shootTimer: number
  lastShotFrame?: number
  fireCool: number
  catchTimer: number
  jamOff: number
  deathTimer: number
  deathVariant: DeathVariant
}

export interface Rat {
  ox: number
  oz: number
  vx: number
  vz: number
  dead: boolean
  phase: number
}

export interface Shelter {
  id: string
  position: Vec3
  hp: number
  maxhp: number
  w: number
  d: number
  h: number
  yaw: number
  dead: boolean
  command: boolean
  rats: Rat[]
}

export interface EnemyDrone {
  id: string
  position: Vec3
  velocity: Vec3
  hp: number
  cool: number
  dead: boolean
  immune: boolean
  visible: boolean
  jamOff: number
}

export interface CargoNet {
  id: string
  position: Vec3
  velocity: Vec3
  ticks: number
}

export interface ImpactView {
  soldierId: string
  yaw: number
  untilFrame: number
}

export interface Aftermath {
  result: 'gameover' | 'levelclear' | 'victory'
  groundCrash: boolean
  untilFrame: number
}

export interface BlastMark {
  kind: 'munition' | 'ram' | 'crash'
  id: string
  x: number
  z: number
  /** Height of a burst that went off above the ground, e.g. on a boss hull. */
  y?: number
  frame: number
}

export interface EwTower {
  id: string
  position: Vec3
  r: number
  hp: number
  maxhp: number
  dead: boolean
  immune: boolean
}

export interface Munition {
  id: string
  position: Vec3
  velocity: Vec3
  alt: number
  groundX: number
  groundZ: number
  dropHeight: number
  rot: number
  spin: number
  isBigBall: boolean
  done: boolean
}

export interface Bullet {
  id: string
  position: Vec3
  velocity: Vec3
  life: number
  enemy: boolean
}

export interface Particle {
  id: string
  position: Vec3
  velocity: Vec3
  life: number
  max: number
  color: string
  r: number
}

export interface Wind {
  x: number
  z: number
}

export interface InputState {
  forward: number
  lateral: number
  altitude: number
  yaw: number
  drop: boolean
}
