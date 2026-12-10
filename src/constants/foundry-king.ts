import { BOSS_ARENA } from '@/constants/bosses'
import type { FoundrySide, FoundryStation } from '@/types/boss'

type Triple = [number, number, number]

/**
 * boss-1.glb is authored nose-down, mid-stride, with its rear leg in the air.
 * Pitching it back about the front feet plants all three feet and levels the hull.
 * "Local" below means metres in that standing frame: +Z nose, +Y up, origin on the ground under the hull.
 */
const SCALE = 10
const STAND_PITCH = -0.412
const STAND_PIVOT: Triple = [0, 0.25, 0.085]
const ORIGIN: Triple = [-0.14, 0.25, -0.13]

function standDirection(raw: Triple): Triple {
  const c = Math.cos(STAND_PITCH)
  const s = Math.sin(STAND_PITCH)
  return [raw[0], raw[1] * c - raw[2] * s, raw[1] * s + raw[2] * c]
}

/** GLB point → local metres. */
export function rigPoint(raw: Triple): Triple {
  const [x, y, z] = standDirection([raw[0], raw[1] - STAND_PIVOT[1], raw[2] - STAND_PIVOT[2]])
  return [
    (x - ORIGIN[0]) * SCALE,
    (y + STAND_PIVOT[1] - ORIGIN[1]) * SCALE,
    (z + STAND_PIVOT[2] - ORIGIN[2]) * SCALE,
  ]
}

/** GLB direction → local direction (unit length). */
export function rigDirection(raw: Triple): Triple {
  const [x, y, z] = standDirection(raw)
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

const deg = Math.PI / 180

/** Node names as GLTFLoader sanitises them, with pivots measured in GLB units. */
export const FOUNDRY_RIG = {
  scale: SCALE,
  standPitch: STAND_PITCH,
  standPivot: STAND_PIVOT,
  origin: ORIGIN,
  hull: 'machine_body',
  /** `side` is the outward direction of the leg along local X. */
  legs: [
    { node: 'leg1', pivot: [-0.368, 0.493, 0.145], foot: [-0.42, 0.252, 0.119], side: -1 },
    { node: 'leg2', pivot: [0.113, 0.499, 0.079], foot: [0.117, 0.25, 0.048], side: 1 },
    { node: 'leg3', pivot: [-0.368, 0.657, -0.268], foot: [-0.418, 0.447, -0.365], side: -1 },
  ] as { node: string; pivot: Triple; foot: Triple; side: number }[],
  cannon: {
    nodes: ['cannon', 'tripo_part_13', 'tripo_part_14'],
    pivot: [-0.028, 0.73, 0.171] as Triple,
    axis: [0.131, 0.729, 0.671] as Triple,
    length: 0.262,
  },
  sofa: { nodes: ['chair'], pivot: [-0.19, 0.76, 0] as Triple },
  king: { nodes: ['king', 'tripo_part_7'] },
  bell: { node: 'bell', pivot: [-0.373, 1.059, 0.157] as Triple },
  /** Rods in the fire chamber and under the furnace pump along these GLB axes. */
  pistons: [
    { nodes: ['fire_camera', 'fire_camera2', 'fire_camera_4', 'tripo_part_11'], axis: [0.22, 0.97, 0.06] as Triple, travel: 0.016, rate: 9 },
    { nodes: ['fire_camera_3', 'tripo_part_20'], axis: [-0.19, 0.98, 0.1] as Triple, travel: 0.012, rate: 7 },
    { nodes: ['fire_bottom', 'fire_bottom001', 'fire_bottom002', 'fire_bottomn'], axis: [0, 0.86, 0.51] as Triple, travel: 0.01, rate: 5 },
  ],
  chamberFire: [-0.262, 0.615, 0.082] as Triple,
  furnaceGlow: [-0.11, 0.36, -0.09] as Triple,
  /** Both worker rigs are mixamo skeletons. GLTFLoader suffixes the second one's bones. */
  workers: [
    { root: 'Armature', suffix: '', height: 0.876, tool: 'hammer' },
    { root: 'Armature001', suffix: '_1', height: 0.947, tool: 'key' },
  ],
  /**
   * Worker clips by role. The first clip whose name matches wins,
   * so a re-export with dig or hammer clips is picked up without code changes.
   */
  workerClips: {
    climb: [/climb/i],
    work: [/dig/i, /hammer/i, /work/i, /repair/i, /climb/i],
    fall: [/fall/i, /dead/i],
  },
  /** Seconds of the fall clip it takes the worker to hit the floor. */
  fallCollapse: 1.4,
}

const cannonPivot = rigPoint(FOUNDRY_RIG.cannon.pivot)
const cannonRest = rigDirection(FOUNDRY_RIG.cannon.axis)
const sofaBase = rigPoint(FOUNDRY_RIG.sofa.pivot)

function slots(list: [number, number][]) {
  return list.map(([bearing, height]) => ({ bearing: bearing * deg, height }))
}

/** Rules and feel of the fight. Distances in metres, time in 60 Hz ticks. */
export const FOUNDRY_KING = {
  /** Balls that must land in the furnace. */
  coreHits: 3,
  walkSpeed: 0.022,
  walkAccel: 0.0008,
  turnRate: 0.011,
  arenaRadius: BOSS_ARENA.radius,
  /** Ground covered by one full walk cycle, and how much a turn in place counts as walking. */
  strideLength: 2.1,
  turnStride: 2.6,
  /** Share of the cycle a leg spends in the air. */
  swingShare: 0.3,
  legOffsets: [0, 2 / 3, 1 / 3],
  feet: FOUNDRY_RIG.legs.map(leg => rigPoint(leg.foot)),

  hullRadius: 2.8,
  hullFloor: 0.6,
  hullTop: sofaBase[1] + 0.35,
  sofa: sofaBase,
  sofaRadius: 1.9,
  sofaTop: sofaBase[1] + 3.3,
  /** Blasts farther than this from the hull axis do nothing to him. */
  blastReach: 7,
  ramDamage: 30,

  /** Per core hit already taken. */
  repairTicks: [450, 390, 330],
  openTicks: 450,
  hatch: [sofaBase[0], sofaBase[1] + 0.1, sofaBase[2]] as Triple,
  hatchRadius: 2,
  plates: {
    bell: { bearing: -104 * deg, height: 3.35 },
    chimney: { bearing: 84 * deg, height: 3.35 },
  } as Record<FoundrySide, { bearing: number; height: number }>,

  breath: {
    range: 58,
    aimTicks: 66,
    ventTicks: 120,
    cooldown: [400, 320, 240],
    /** How fast the chimney follows the drone while aiming and while venting (rad/tick). */
    aimTrack: 0.035,
    ventTrack: 0.0085,
    reach: 40,
    frontSpeed: 0.9,
    radius: 1,
    spread: 0.1,
    damage: 1.1,
    push: 0.004,
    pivot: cannonPivot,
    barrel: FOUNDRY_RIG.cannon.length * SCALE,
    restYaw: Math.atan2(cannonRest[0], cannonRest[2]),
    restElevation: Math.asin(cannonRest[1]),
    yawLimit: 1.75,
    elevationMin: 0.45,
    elevationMax: 1.52,
  },

  workers: {
    pool: 18,
    height: 1.3,
    chamberCrew: 2,
    repairCrew: 3,
    spawnTicks: 9,
    climbTicks: 46,
    climbFrom: 1.7,
    shift: [70, 190],
    standOff: 0.28,
    gravity: 0.0036,
    hop: 0.045,
    corpseTicks: 420,
    maxCorpses: 7,
    slots: {
      chamber: slots([[-50, 3.1], [-68, 4.1], [-82, 2.9], [-60, 2.4]]),
      bell: slots([[-92, 4.2], [-114, 4.3], [-124, 3], [-100, 2.5]]),
      chimney: slots([[72, 4.2], [96, 4.3], [108, 3], [80, 2.5]]),
    } as Record<FoundryStation, { bearing: number; height: number }[]>,
  },

  stomp: {
    delay: 14,
    /** Leg rises until `hit`, lands on that tick, then settles. */
    hit: 24,
    ticks: 40,
    reach: 2.3,
    footfallReach: 1.4,
  },

  deathTicks: 330,
}
