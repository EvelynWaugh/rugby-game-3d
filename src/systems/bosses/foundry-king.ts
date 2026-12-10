import { DIFFICULTIES } from '@/constants/difficulty'
import { FOUNDRY_KING as K } from '@/constants/foundry-king'
import { BOSS_ARENA, BOSSES } from '@/constants/bosses'
import { SCORE } from '@/constants/game'
import { samplePath } from '@/systems/path-system'
import type {
  BossSpawnContext,
  BossStrike,
  BossStrikeResult,
  BossSystem,
  BossTickContext,
  BossTickResult,
} from '@/systems/bosses/boss-system'
import type {
  BossHudInfo,
  FoundryKingState,
  FoundryPlate,
  FoundrySide,
  FoundryStation,
  FoundryWorker,
} from '@/types/boss'
import type { DifficultyKey, Drone, Munition, Vec3 } from '@/types/game'
import { clamp, distXZ, rand, uid } from '@/utils/math'

type Triple = [number, number, number]

const TAU = Math.PI * 2
const SIDES: FoundrySide[] = ['bell', 'chimney']
const STATIONS: FoundryStation[] = ['bell', 'chimney', 'chamber']
const SIDE_LABEL: Record<FoundrySide, string> = { bell: 'BELL FLANK', chimney: 'CHIMNEY FLANK' }
const NO_STRIKE: BossStrikeResult = { scoreDelta: 0, shake: 0 }

function angleDelta(to: number, from: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

/** Easier clearances give more time between his moves. */
function pace(difficulty: DifficultyKey) {
  return clamp(DIFFICULTIES[difficulty].enemyRate, 0.75, 1.5)
}

function stage(boss: FoundryKingState) {
  return clamp(boss.maxhp - boss.hp, 0, K.repairTicks.length - 1)
}

export function foundryToWorld(boss: FoundryKingState, local: Triple): Vec3 {
  const c = Math.cos(boss.yaw)
  const s = Math.sin(boss.yaw)
  return {
    x: boss.position.x + local[0] * c + local[2] * s,
    y: boss.position.y + local[1],
    z: boss.position.z - local[0] * s + local[2] * c,
  }
}

function toLocal(boss: FoundryKingState, point: { x: number; z: number }) {
  const dx = point.x - boss.position.x
  const dz = point.z - boss.position.z
  const c = Math.cos(boss.yaw)
  const s = Math.sin(boss.yaw)
  return { x: dx * c - dz * s, z: dx * s + dz * c }
}

/** Where a leg is in its step: `lift` 0..1 off the ground, `reach` -1 (trailing) .. 1 (leading). */
export function foundryLegStep(gait: number, leg: number) {
  const cycle = gait / TAU + K.legOffsets[leg]
  const u = cycle - Math.floor(cycle)
  if (u < K.swingShare) {
    const s = u / K.swingShare
    return { lift: Math.sin(Math.PI * s), reach: -1 + 2 * s * s * (3 - 2 * s), planted: false }
  }
  return { lift: 0, reach: 1 - 2 * (u - K.swingShare) / (1 - K.swingShare), planted: true }
}

/** Mouth of the chimney and the way it points, in world space. */
export function foundryBreathRay(boss: FoundryKingState) {
  const heading = boss.yaw + boss.breath.yaw
  const flat = Math.cos(boss.breath.elevation)
  const direction = {
    x: Math.sin(heading) * flat,
    y: Math.sin(boss.breath.elevation),
    z: Math.cos(heading) * flat,
  }
  const pivot = foundryToWorld(boss, K.breath.pivot)
  const origin = {
    x: pivot.x + direction.x * K.breath.barrel,
    y: pivot.y + direction.y * K.breath.barrel,
    z: pivot.z + direction.z * K.breath.barrel,
  }
  return { origin, direction }
}

/** How far the flame front has travelled since the vent began. */
export function foundryBreathReach(boss: FoundryKingState) {
  if (boss.breath.phase !== 'vent') return 0
  return Math.min(K.breath.reach, (K.breath.ventTicks - boss.breath.ticks) * K.breath.frontSpeed)
}

/** Height of a mechanic on the hull, including the climb up from the underside. */
export function foundryWorkerHeight(worker: FoundryWorker) {
  if (worker.phase !== 'climb') return worker.height
  const t = clamp(worker.ticks / K.workers.climbTicks, 0, 1)
  return K.workers.climbFrom + (worker.height - K.workers.climbFrom) * t
}

function makePlate(): FoundryPlate {
  return { breached: false, repair: 0, repairTotal: 1, fresh: false, slamFrame: -999, blownFrame: -999 }
}

function createFoundryKing({ curve }: BossSpawnContext): FoundryKingState {
  const sample = samplePath({ curve, pathT: BOSS_ARENA.pathT, lateral: 0, altitude: 0 })
  const home = { x: sample.position.x, y: 0, z: sample.position.z }
  return {
    kind: 'foundry-king',
    id: uid('boss'),
    position: { ...home },
    // He starts out facing back down the road, toward the incoming drone.
    yaw: Math.atan2(-sample.tangent.x, -sample.tangent.z),
    home,
    waypoint: { x: home.x, z: home.z },
    speed: 0,
    turn: 0,
    gait: 0,
    hp: K.coreHits,
    maxhp: K.coreHits,
    plates: { bell: makePlate(), chimney: makePlate() },
    furnaceOpen: 0,
    furnaceTotal: K.openTicks,
    stagger: 0,
    invulnerable: 0,
    ramCool: 0,
    breath: {
      phase: 'idle',
      ticks: 0,
      cooldown: 240,
      yaw: K.breath.restYaw,
      elevation: K.breath.restElevation,
    },
    bell: 0,
    workers: [],
    spawnCool: 30,
    stomps: [],
    dying: 0,
    dead: false,
    callout: null,
  }
}

function say(boss: FoundryKingState, text: string, frame: number, ticks = 170) {
  boss.callout = { text, until: frame + ticks }
}

// ── Mechanics ────────────────────────────────────────────────────────────────

function freePoolIndex(boss: FoundryKingState) {
  const used = new Set(boss.workers.map(w => w.pool))
  for (let i = 0; i < K.workers.pool; i++) if (!used.has(i)) return i

  // Every mesh is busy: give up the oldest body on the ground.
  let oldest: FoundryWorker | null = null
  for (const w of boss.workers) {
    if (w.phase !== 'flat' && w.phase !== 'dead') continue
    if (!oldest || w.ticks > oldest.ticks) oldest = w
  }
  if (!oldest) return -1
  const { id, pool } = oldest
  boss.workers = boss.workers.filter(w => w.id !== id)
  return pool
}

function spawnWorker(boss: FoundryKingState, station: FoundryStation) {
  const pool = freePoolIndex(boss)
  if (pool < 0) return

  const options = K.workers.slots[station]
  const taken = boss.workers.filter(w => w.station === station && (w.phase === 'climb' || w.phase === 'work'))
  const open = options.filter(slot => !taken.some(w => w.bearing === slot.bearing && w.height === slot.height))
  const pick = open.length > 0 ? open : options
  const slot = pick[Math.floor(Math.random() * pick.length)]

  boss.workers.push({
    id: uid('mech'),
    pool,
    station,
    bearing: slot.bearing,
    height: slot.height,
    phase: 'climb',
    ticks: 0,
    shift: rand(K.workers.shift[0], K.workers.shift[1]),
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    leg: -1,
  })
}

/** Throw a mechanic off the hull so that he lands where a leg is about to come down. */
function dropWorker(boss: FoundryKingState, worker: FoundryWorker) {
  if (worker.phase !== 'climb' && worker.phase !== 'work') return

  const radius = K.hullRadius + K.workers.standOff
  const local: Triple = [Math.sin(worker.bearing) * radius, foundryWorkerHeight(worker), Math.cos(worker.bearing) * radius]
  const start = foundryToWorld(boss, local)

  let leg = 0
  let nearest = Infinity
  for (const [i, foot] of K.feet.entries()) {
    const d = Math.hypot(foot[0] - local[0], foot[2] - local[2])
    if (d < nearest) {
      nearest = d
      leg = i
    }
  }

  const hop = K.workers.hop
  const fallTicks = (hop + Math.sqrt(hop * hop + 2 * K.workers.gravity * start.y)) / K.workers.gravity
  // He keeps walking while the body falls, so lead the foot by that much ground.
  const lead = (fallTicks + K.stomp.delay + K.stomp.hit) * boss.speed
  const foot = foundryToWorld(boss, K.feet[leg])
  const targetX = foot.x + Math.sin(boss.yaw) * lead + rand(-0.45, 0.45)
  const targetZ = foot.z + Math.cos(boss.yaw) * lead + rand(-0.45, 0.45)

  worker.position = start
  worker.velocity = { x: (targetX - start.x) / fallTicks, y: hop, z: (targetZ - start.z) / fallTicks }
  // He was facing the hull, so he goes down backwards.
  worker.yaw = boss.yaw + worker.bearing + Math.PI
  worker.phase = 'fall'
  worker.ticks = 0
  worker.leg = leg
}

function dropCrew(boss: FoundryKingState, pick: (worker: FoundryWorker) => boolean) {
  for (const w of boss.workers) if (pick(w)) dropWorker(boss, w)
}

function flatten(worker: FoundryWorker) {
  worker.phase = 'flat'
  worker.ticks = 0
  worker.leg = -1
}

function updateWorkers(boss: FoundryKingState, footfalls: number[]) {
  const crew: Record<FoundryStation, number> = { bell: 0, chimney: 0, chamber: 0 }
  for (const w of boss.workers) if (w.phase === 'climb' || w.phase === 'work') crew[w.station]++

  const alive = boss.dying === 0 && !boss.dead
  const rush = boss.furnaceOpen > 0 ? 1 : 0
  const want: Record<FoundryStation, number> = {
    chamber: alive ? K.workers.chamberCrew + stage(boss) : 0,
    bell: alive && boss.plates.bell.breached ? K.workers.repairCrew + rush : 0,
    chimney: alive && boss.plates.chimney.breached ? K.workers.repairCrew + rush : 0,
  }

  if (boss.spawnCool > 0) boss.spawnCool--
  const short = STATIONS.find(station => crew[station] < want[station])
  if (short && boss.spawnCool <= 0) {
    spawnWorker(boss, short)
    boss.spawnCool = K.workers.spawnTicks
    // He rings whenever he needs another crew.
    if (boss.bell < 24) boss.bell = 24
  }

  for (const w of boss.workers) {
    w.ticks++
    if (w.phase === 'climb') {
      if (w.ticks >= K.workers.climbTicks) {
        w.phase = 'work'
        w.ticks = 0
      }
    } else if (w.phase === 'work') {
      if (w.ticks >= w.shift) dropWorker(boss, w)
    } else if (w.phase === 'fall') {
      w.velocity.y -= K.workers.gravity
      w.position.x += w.velocity.x
      w.position.y += w.velocity.y
      w.position.z += w.velocity.z
      if (w.position.y <= 0) {
        w.position.y = 0
        w.velocity = { x: 0, y: 0, z: 0 }
        w.phase = 'dead'
        w.ticks = 0
      }
    } else if (w.phase === 'dead' && w.leg >= 0 && w.ticks >= K.stomp.delay) {
      if (!boss.stomps.some(s => s.leg === w.leg)) {
        boss.stomps.push({ leg: w.leg, workerId: w.id, ticks: 0 })
        w.leg = -1
      }
    }
  }

  boss.stomps = boss.stomps.filter(stomp => {
    stomp.ticks++
    if (stomp.ticks === K.stomp.hit) {
      const victim = boss.workers.find(w => w.id === stomp.workerId)
      const foot = foundryToWorld(boss, K.feet[stomp.leg])
      if (victim?.phase === 'dead' && distXZ(foot, victim.position) < K.stomp.reach) flatten(victim)
    }
    return stomp.ticks < K.stomp.ticks
  })

  // An ordinary step lands just as hard on anyone lying under it.
  for (const leg of footfalls) {
    const foot = foundryToWorld(boss, K.feet[leg])
    for (const w of boss.workers) {
      if (w.phase === 'dead' && distXZ(foot, w.position) < K.stomp.footfallReach) flatten(w)
    }
  }

  boss.workers = boss.workers.filter(w =>
    !((w.phase === 'flat' || w.phase === 'dead') && w.ticks > K.workers.corpseTicks))

  const bodies = boss.workers
    .filter(w => w.phase === 'flat' || (w.phase === 'dead' && w.leg < 0))
    .sort((a, b) => b.ticks - a.ticks)
  for (const extra of bodies.slice(0, Math.max(0, bodies.length - K.workers.maxCorpses))) {
    boss.workers = boss.workers.filter(w => w.id !== extra.id)
  }
}

// ── Armor and furnace ────────────────────────────────────────────────────────

/** The fresh plate goes on and the lid comes down on the crew that fitted it. */
function slamPlate(boss: FoundryKingState, side: FoundrySide, frame: number) {
  const plate = boss.plates[side]
  if (!plate.breached) return
  plate.breached = false
  plate.repair = 0
  plate.fresh = true
  plate.slamFrame = frame
  dropCrew(boss, w => w.station === side)
}

function updateArmor(boss: FoundryKingState, frame: number) {
  if (boss.furnaceOpen > 0) {
    boss.furnaceOpen--
    if (boss.furnaceOpen > 0) return
    // Nobody dropped a ball inside. Both patches go on almost at once.
    for (const side of SIDES) boss.plates[side].repair = Math.min(boss.plates[side].repair, 40)
    say(boss, 'FURNACE SEALED', frame)
    return
  }

  for (const side of SIDES) {
    const plate = boss.plates[side]
    if (!plate.breached) continue
    plate.repair--
    if (plate.repair > 0) continue
    slamPlate(boss, side, frame)
    say(boss, 'FRESH PLATE — ARMOR RESTORED', frame)
  }
}

function coreHit(boss: FoundryKingState, frame: number): BossStrikeResult {
  boss.hp--
  boss.furnaceOpen = 0
  boss.breath.phase = 'idle'
  dropCrew(boss, () => true)

  if (boss.hp <= 0) {
    boss.hp = 0
    boss.dying = K.deathTicks
    boss.bell = K.deathTicks
    boss.stomps = []
    say(boss, 'THE BELL RINGS. NOBODY COMES.', frame, K.deathTicks)
    return { scoreDelta: SCORE.bossCore, shake: 3 }
  }

  for (const side of SIDES) slamPlate(boss, side, frame)
  boss.invulnerable = 90
  boss.stagger = 70
  boss.bell = 120
  boss.breath.cooldown = 150
  say(boss, `FURNACE HIT — ${boss.hp} TO GO`, frame)
  return { scoreDelta: SCORE.bossCore, shake: 2.6 }
}

function strikeFoundryKing(boss: FoundryKingState, strike: BossStrike, ctx: BossTickContext): BossStrikeResult {
  if (boss.dead || boss.dying > 0) return NO_STRIKE

  const local = toLocal(boss, strike)
  if (Math.hypot(local.x, local.z) > K.blastReach) return NO_STRIKE

  if (boss.furnaceOpen > 0) {
    const inside = strike.direct && Math.hypot(local.x - K.hatch[0], local.z - K.hatch[2]) < K.hatchRadius
    if (inside) return coreHit(boss, ctx.frame)
    return { scoreDelta: 0, shake: 0.6 }
  }
  if (boss.invulnerable > 0) return NO_STRIKE

  const side: FoundrySide = local.x < 0 ? 'bell' : 'chimney'
  const other: FoundrySide = side === 'bell' ? 'chimney' : 'bell'
  const plate = boss.plates[side]
  dropCrew(boss, w => w.station === side || (side === 'bell' && w.station === 'chamber'))

  if (plate.breached) {
    say(boss, 'SAME FLANK — NO EFFECT', ctx.frame, 110)
    return { scoreDelta: 0, shake: 0.6 }
  }

  plate.breached = true
  plate.repairTotal = Math.round(K.repairTicks[stage(boss)] * pace(ctx.difficulty))
  plate.repair = plate.repairTotal
  plate.blownFrame = ctx.frame
  boss.stagger = 18
  boss.bell = 90
  boss.spawnCool = 0

  if (boss.plates[other].breached) {
    // Both repairs ordered at once: the furnace stands open while the crews are busy.
    boss.furnaceTotal = Math.round(K.openTicks * pace(ctx.difficulty))
    boss.furnaceOpen = boss.furnaceTotal
    boss.breath.phase = 'idle'
    boss.breath.cooldown = Math.max(boss.breath.cooldown, 120)
    boss.bell = boss.furnaceTotal
    boss.callout = null
  } else {
    say(boss, 'PLATE BREACHED — HIT THE OTHER FLANK BEFORE THE PATCH', ctx.frame, 220)
  }
  return { scoreDelta: SCORE.bossPlate, shake: 1.6 }
}

function interceptFoundryKing(boss: FoundryKingState, munitions: Munition[]): Vec3[] {
  if (boss.dead) return []
  const bursts: Vec3[] = []
  for (const m of munitions) {
    if (m.done) continue
    const local = toLocal(boss, m.position)
    const y = m.position.y - boss.position.y
    const onHull = y <= K.hullTop && y > K.hullFloor && Math.hypot(local.x, local.z) < K.hullRadius
    // With the furnace open the sofa has tipped clear of the hatch.
    const onSofa = boss.furnaceOpen === 0 && y <= K.sofaTop && y > K.hullFloor
      && Math.hypot(local.x - K.sofa[0], local.z - K.sofa[2]) < K.sofaRadius
    if (!onHull && !onSofa) continue
    m.done = true
    bursts.push({ ...m.position })
  }
  return bursts
}

// ── Movement and attacks ─────────────────────────────────────────────────────

function updateMovement(boss: FoundryKingState, drone: Drone): number[] {
  const halted = boss.furnaceOpen > 0 || boss.stagger > 0
  const hunting = boss.breath.phase !== 'idle'

  let dx = boss.waypoint.x - boss.position.x
  let dz = boss.waypoint.z - boss.position.z
  if (Math.hypot(dx, dz) < 2) {
    const angle = rand(0, TAU)
    const radius = rand(4, K.arenaRadius)
    boss.waypoint = { x: boss.home.x + Math.sin(angle) * radius, z: boss.home.z + Math.cos(angle) * radius }
    dx = boss.waypoint.x - boss.position.x
    dz = boss.waypoint.z - boss.position.z
  }

  // The chimney only swings so far, so he squares up to the drone while he breathes.
  const want = hunting
    ? Math.atan2(drone.position.x - boss.position.x, drone.position.z - boss.position.z)
    : Math.atan2(dx, dz)
  const off = angleDelta(want, boss.yaw)
  const turnRate = hunting ? K.turnRate * 1.5 : K.turnRate
  boss.turn = halted ? 0 : clamp(off, -turnRate, turnRate)
  boss.yaw += boss.turn

  const cruise = hunting ? K.walkSpeed * 0.4 : Math.abs(off) < 0.6 ? K.walkSpeed : K.walkSpeed * 0.3
  boss.speed += clamp((halted ? 0 : cruise) - boss.speed, -K.walkAccel * 2, K.walkAccel)
  boss.position.x += Math.sin(boss.yaw) * boss.speed
  boss.position.z += Math.cos(boss.yaw) * boss.speed

  const before = boss.gait
  boss.gait += (boss.speed + Math.abs(boss.turn) * K.turnStride) / K.strideLength * TAU

  const footfalls: number[] = []
  for (let leg = 0; leg < K.feet.length; leg++) {
    if (!foundryLegStep(before, leg).planted && foundryLegStep(boss.gait, leg).planted) footfalls.push(leg)
  }
  return footfalls
}

function updateBreath(boss: FoundryKingState, { drone, difficulty }: BossTickContext, out: BossTickResult) {
  const breath = boss.breath
  const B = K.breath

  if (breath.phase === 'idle') {
    breath.yaw += clamp(B.restYaw - breath.yaw, -0.012, 0.012)
    breath.elevation += clamp(B.restElevation - breath.elevation, -0.012, 0.012)
    if (breath.cooldown > 0) breath.cooldown--
    const busy = boss.furnaceOpen > 0 || boss.stagger > 0
    const near = distXZ(boss.position, drone.position) < B.range
    if (!busy && near && breath.cooldown <= 0) {
      breath.phase = 'aim'
      breath.ticks = B.aimTicks
    }
    return
  }

  const pivot = foundryToWorld(boss, B.pivot)
  const toX = drone.position.x - pivot.x
  const toY = drone.position.y - pivot.y
  const toZ = drone.position.z - pivot.z
  const wantYaw = clamp(angleDelta(Math.atan2(toX, toZ), boss.yaw), -B.yawLimit, B.yawLimit)
  const wantElevation = clamp(Math.atan2(toY, Math.hypot(toX, toZ)), B.elevationMin, B.elevationMax)
  const track = breath.phase === 'aim' ? B.aimTrack : B.ventTrack
  breath.yaw += clamp(wantYaw - breath.yaw, -track, track)
  breath.elevation += clamp(wantElevation - breath.elevation, -track, track)
  breath.ticks--

  if (breath.phase === 'aim') {
    if (breath.ticks > 0) return
    breath.phase = 'vent'
    breath.ticks = B.ventTicks
    // He vents with the crews still on the hull.
    dropCrew(boss, () => Math.random() < 0.45)
    return
  }

  const { origin, direction } = foundryBreathRay(boss)
  const rx = drone.position.x - origin.x
  const ry = drone.position.y - origin.y
  const rz = drone.position.z - origin.z
  const along = rx * direction.x + ry * direction.y + rz * direction.z
  if (along > -0.5 && along < foundryBreathReach(boss)) {
    const off = Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - along * along))
    if (off < B.radius + Math.max(0, along) * B.spread) {
      out.droneDamage += B.damage
      out.droneHit = 6
      // The column of heat throws the drone about.
      drone.velocity.x += direction.x * B.push
      drone.velocity.y += direction.y * B.push
      drone.velocity.z += direction.z * B.push
    }
  }

  if (breath.ticks <= 0) {
    breath.phase = 'idle'
    breath.cooldown = Math.round(B.cooldown[stage(boss)] * pace(difficulty))
  }
}

/** Flying into the machine costs battery and bounces the drone clear. */
function updateRam(boss: FoundryKingState, drone: Drone, out: BossTickResult) {
  if (boss.ramCool > 0) {
    boss.ramCool--
    return
  }
  const y = drone.position.y - boss.position.y
  const local = toLocal(boss, drone.position)
  const hullOff = Math.hypot(local.x, local.z)
  const sofaOff = Math.hypot(local.x - K.sofa[0], local.z - K.sofa[2])
  const inHull = y < K.hullTop && hullOff < K.hullRadius + 0.3
  const inSofa = y < K.sofaTop && sofaOff < K.sofaRadius
  if (!inHull && !inSofa) return

  const dx = drone.position.x - boss.position.x
  const dz = drone.position.z - boss.position.z
  const away = Math.hypot(dx, dz) || 1
  drone.velocity.x = dx / away * 0.14
  drone.velocity.z = dz / away * 0.14
  drone.velocity.y = Math.max(drone.velocity.y, 0.03)
  boss.ramCool = 40
  out.droneDamage += K.ramDamage
  out.droneHit = 10
  out.shake = Math.max(out.shake, 1.4)
}

function updateDeath(boss: FoundryKingState, out: BossTickResult) {
  boss.dying--
  boss.speed = 0
  boss.turn = 0
  boss.bell = Math.max(boss.bell, 2)
  boss.breath.phase = 'idle'

  if (boss.dying > 0) {
    if (boss.dying % 24 !== 0 || boss.dying > K.deathTicks - 70) return
    // The fire has nowhere to go: the hull starts to burst from inside.
    const burst = foundryToWorld(boss, [rand(-2.4, 2.4), rand(1.8, 5), rand(-2.4, 2.4)])
    out.blasts.push({ kind: 'ram', ...burst })
    out.shake = Math.max(out.shake, 1.2)
    return
  }

  boss.dead = true
  boss.callout = null
  out.blasts.push({ kind: 'munition', ...foundryToWorld(boss, [0, 3.2, 0]) })
  out.blasts.push({ kind: 'crash', ...foundryToWorld(boss, [0.8, 0.05, -0.6]) })
  out.scoreDelta += SCORE.boss
  out.shake = 3.2
}

function updateFoundryKing(boss: FoundryKingState, ctx: BossTickContext): BossTickResult {
  const out: BossTickResult = { blasts: [], scoreDelta: 0, droneDamage: 0, droneHit: 0, shake: 0 }

  if (boss.callout && ctx.frame >= boss.callout.until) boss.callout = null
  if (boss.bell > 0) boss.bell--

  if (boss.dead) {
    updateWorkers(boss, [])
    return out
  }
  if (boss.dying > 0) {
    updateDeath(boss, out)
    updateWorkers(boss, [])
    return out
  }

  if (boss.stagger > 0) boss.stagger--
  if (boss.invulnerable > 0) boss.invulnerable--

  updateArmor(boss, ctx.frame)
  const footfalls = updateMovement(boss, ctx.drone)
  updateBreath(boss, ctx, out)
  updateWorkers(boss, footfalls)
  updateRam(boss, ctx.drone, out)
  return out
}

function describeFoundryKing(boss: FoundryKingState): BossHudInfo {
  const gauges = SIDES.map(side => {
    const plate = boss.plates[side]
    if (!plate.breached) {
      return { label: SIDE_LABEL[side], text: plate.fresh ? 'FRESH PLATE' : 'ARMORED', value: 1, tone: 'ok' as const }
    }
    return {
      label: SIDE_LABEL[side],
      text: boss.furnaceOpen > 0 ? 'BREACHED' : 'PATCHING',
      value: 1 - plate.repair / plate.repairTotal,
      tone: 'warn' as const,
    }
  })

  let alert: BossHudInfo['alert'] = null
  if (boss.dying > 0) alert = { text: 'THE BELL RINGS. NOBODY COMES.', value: boss.dying / K.deathTicks }
  else if (boss.furnaceOpen > 0) alert = { text: 'FURNACE OPEN — DROP A BALL INSIDE', value: boss.furnaceOpen / boss.furnaceTotal }
  else if (boss.breath.phase !== 'idle') alert = { text: 'FURNACE BREATH — MOVE', value: 1 }

  return {
    name: BOSSES['foundry-king'].name,
    pips: boss.hp,
    pipsMax: boss.maxhp,
    pipsLabel: 'FURNACE CORE',
    gauges,
    alert,
    callout: boss.dying > 0 ? null : boss.callout?.text ?? null,
  }
}

export const foundryKingSystem: BossSystem<FoundryKingState> = {
  create: createFoundryKing,
  intercept: interceptFoundryKing,
  strike: strikeFoundryKing,
  update: updateFoundryKing,
  hud: describeFoundryKing,
}
