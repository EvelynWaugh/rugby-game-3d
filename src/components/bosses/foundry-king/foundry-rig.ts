import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { FOUNDRY_RIG as R } from '@/constants/foundry-king'
import { useGameStore } from '@/stores/use-game-store'
import type { FoundryKingState } from '@/types/boss'
import { enableShadows } from '@/utils/model-fit'

type Triple = [number, number, number]

export interface FoundryPiston {
  node: THREE.Object3D
  base: THREE.Vector3
  axis: THREE.Vector3
  travel: number
  rate: number
  phase: number
}

export interface FoundryRig {
  /** Root of the machine in local metres: +Z nose, origin on the ground under the hull. */
  frame: THREE.Group
  /** Pivot groups, with the positions they hold when nothing moves (GLB units). */
  legs: THREE.Group[]
  legRest: THREE.Vector3[]
  cannon: THREE.Group
  sofa: THREE.Group
  sofaRest: THREE.Vector3
  king: THREE.Group
  bell: THREE.Group
  pistons: FoundryPiston[]
  /** Rotation from the GLB pose to the standing pose, and back. */
  stand: THREE.Quaternion
  standInverse: THREE.Quaternion
  /** Distance from the hull axis to its skin at a bearing (rad from the nose) and height (m). */
  hullRadius: (bearing: number, height: number) => number
}

/** Latest tick of the fight, read inside `useFrame` so the views do not re-render 60 times a second. */
export function readFoundryKing(): FoundryKingState | null {
  const boss = useGameStore.getState().boss
  return boss?.kind === 'foundry-king' ? boss : null
}

const BEARING_BINS = 36
const HEIGHT_BINS = 10
const HEIGHT_STEP = 0.5
const HULL_DEFAULT = 2.4
const HULL_MAX = 3.3

/** Outline of the hull, sampled from its vertices, so crews and plates sit on the skin. */
function probeHull(hull: THREE.Mesh | undefined) {
  const table = new Float32Array(BEARING_BINS * HEIGHT_BINS)
  if (hull) {
    const points = hull.geometry.getAttribute('position')
    const point = new THREE.Vector3()
    for (let i = 0; i < points.count; i++) {
      point.fromBufferAttribute(points, i).applyMatrix4(hull.matrixWorld)
      const level = Math.floor(point.y / HEIGHT_STEP)
      if (level < 0 || level >= HEIGHT_BINS) continue
      const turn = Math.atan2(point.x, point.z) / (Math.PI * 2)
      const bin = Math.floor((turn - Math.floor(turn)) * BEARING_BINS) % BEARING_BINS
      const index = level * BEARING_BINS + bin
      table[index] = Math.max(table[index], Math.hypot(point.x, point.z))
    }
  }
  return (bearing: number, height: number) => {
    const level = THREE.MathUtils.clamp(Math.floor(height / HEIGHT_STEP), 0, HEIGHT_BINS - 1)
    const turn = bearing / (Math.PI * 2)
    const bin = Math.floor((turn - Math.floor(turn)) * BEARING_BINS) % BEARING_BINS
    const radius = table[level * BEARING_BINS + bin]
    return radius > 0.5 ? Math.min(radius, HULL_MAX) : HULL_DEFAULT
  }
}

export function buildFoundryRig(scene: THREE.Object3D): FoundryRig {
  const model = cloneSkinned(scene) as THREE.Group
  // The crew and their tools are drawn separately, one skinned clone per mechanic.
  for (const worker of R.workers) {
    model.getObjectByName(worker.root)?.removeFromParent()
    model.getObjectByName(worker.tool)?.removeFromParent()
  }
  enableShadows(model)
  model.updateMatrixWorld(true)

  function pivot(at: Triple, names: string[], parent: THREE.Object3D = model, parentAt: Triple = [0, 0, 0]) {
    const group = new THREE.Group()
    group.position.set(at[0] - parentAt[0], at[1] - parentAt[1], at[2] - parentAt[2])
    parent.add(group)
    for (const name of names) {
      const node = model.getObjectByName(name)
      if (node) group.attach(node)
    }
    return group
  }

  const legs = R.legs.map(leg => pivot(leg.pivot, [leg.node]))
  const cannon = pivot(R.cannon.pivot, R.cannon.nodes)
  const sofa = pivot(R.sofa.pivot, R.sofa.nodes)
  const king = pivot(R.sofa.pivot, R.king.nodes, sofa, R.sofa.pivot)
  const bell = pivot(R.bell.pivot, [R.bell.node], king, R.sofa.pivot)

  const pistons: FoundryPiston[] = []
  for (const set of R.pistons) {
    for (const [i, name] of set.nodes.entries()) {
      const node = model.getObjectByName(name)
      if (!node) continue
      pistons.push({
        node,
        base: node.position.clone(),
        axis: new THREE.Vector3(...set.axis).normalize(),
        travel: set.travel,
        rate: set.rate,
        phase: i * 1.7 + pistons.length,
      })
    }
  }

  const stand = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), R.standPitch)
  const frame = new THREE.Group()
  const scaled = new THREE.Group()
  scaled.scale.setScalar(R.scale)
  scaled.position.set(-R.origin[0] * R.scale, -R.origin[1] * R.scale, -R.origin[2] * R.scale)
  const pitched = new THREE.Group()
  pitched.position.set(...R.standPivot)
  pitched.quaternion.copy(stand)
  model.position.set(-R.standPivot[0], -R.standPivot[1], -R.standPivot[2])
  frame.add(scaled.add(pitched.add(model)))
  frame.updateMatrixWorld(true)

  return {
    frame,
    legs,
    legRest: legs.map(leg => leg.position.clone()),
    cannon,
    sofa,
    sofaRest: sofa.position.clone(),
    king,
    bell,
    pistons,
    stand,
    standInverse: stand.clone().invert(),
    hullRadius: probeHull(model.getObjectByName(R.hull) as THREE.Mesh | undefined),
  }
}
