import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { Group, LoopOnce, LoopRepeat, Vector3 } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { StaticModel } from '@/components/models/static-model'
import { THIEF_CLIPS, THIEF_MODELS } from '@/constants/models'
import type { Soldier, ThiefRole } from '@/types/game'
import { enableShadows, fitSkinnedToHeight } from '@/utils/model-fit'

export function ThiefPig({ soldier, role }: { soldier: Soldier; role: ThiefRole }) {
  const { scene, animations } = useGLTF(THIEF_MODELS.pig.path)
  const { model, fit, left, right } = useMemo(() => {
    const model = cloneSkinned(scene)
    enableShadows(model)
    return {
      model, fit: fitSkinnedToHeight(model, THIEF_MODELS.pig.targetSize),
      left: model.getObjectByName('mixamorigLeftHand'),
      right: model.getObjectByName('mixamorigRightHand'),
    }
  }, [scene])
  const { actions } = useAnimations(animations, model)
  const root = useRef<Group>(null)
  const cargo = useRef<Group>(null)
  const otherHand = useMemo(() => new Vector3(), [])
  const dropSpeed = useRef(0)
  const appliance = role === 'toilet' || role === 'washer' ? THIEF_MODELS[role] : null
  const clip = pickClip(soldier, role)

  useLayoutEffect(() => {
    const action = actions[clip]
    if (!action) return
    const once = clip === THIEF_CLIPS.fall
    action.reset().setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity)
    action.clampWhenFinished = once
    action.fadeIn(0.12).play()
    return () => { action.fadeOut(0.12) }
  }, [actions, clip])

  useFrame((_, delta) => {
    const item = cargo.current
    if (!item || !appliance || !root.current || !left || !right) return
    if (soldier.dead) {
      dropSpeed.current += 9.8 * delta
      item.position.y = Math.max(appliance.targetSize / 2, item.position.y - dropSpeed.current * delta)
      return
    }
    // Center the load between the animated wrists, with its rear face against the palms.
    left.getWorldPosition(item.position)
    item.position.lerp(right.getWorldPosition(otherHand), 0.5)
    root.current.worldToLocal(item.position)
    item.position.z += role === 'washer' ? 0.38 : 0.34
  })

  return (
    <group ref={root} dispose={null}>
      <group scale={fit.scale}>
        <primitive object={model} position={fit.position} />
      </group>
      {appliance && (
        <group ref={cargo} position={[0, 0.8, 0.34]} rotation={[0, role === 'toilet' ? Math.PI / 2 : 0, 0]}>
          <StaticModel {...appliance} />
        </group>
      )}
    </group>
  )
}

function pickClip(soldier: Soldier, role: ThiefRole) {
  if (soldier.dead) return THIEF_CLIPS.fall
  if (soldier.behavior === 'flee') return THIEF_CLIPS.flee
  if (role === 'toilet' || role === 'washer') return THIEF_CLIPS.carry
  if (role === 'digger' && Math.hypot(soldier.velocity.x, soldier.velocity.z) < 0.001) return THIEF_CLIPS.dig
  return THIEF_CLIPS.walk
}
