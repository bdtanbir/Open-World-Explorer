import { MathUtils, Vector3, type Camera } from 'three'
import type { useControls } from './input'
import type { useRapier, RapierRigidBody } from '@react-three/rapier'

type Physics = ReturnType<typeof useRapier>

export class FollowCamera {
  yaw = 0
  pitch = 0.26
  distance = 5
  private initialized = false
  private focus = new Vector3(0, 1.2, 0)
  private direction = new Vector3()
  private sphere
  private rotation = { x: 0, y: 0, z: 0, w: 1 }

  constructor(rapier: Physics['rapier']) {
    this.sphere = new rapier.Ball(0.2)
  }

  update(camera: Camera, position: Vector3, input: ReturnType<typeof useControls>,
         world: Physics['world'], player: RapierRigidBody, dt: number, waterLevel = -Infinity) {
    this.yaw = MathUtils.damp(this.yaw, input.yaw, 20, dt)
    this.pitch = MathUtils.damp(this.pitch, input.pitch, 20, dt)
    if (!this.initialized) {
      this.focus.y = position.y + 0.31
      this.initialized = true
    }
    this.focus.x = position.x
    this.focus.z = position.z
    this.focus.y = MathUtils.damp(this.focus.y, position.y + 0.31, 12, dt)
    // Limit downward orbit while wading, before sweeping the camera path.
    const minPitch = Math.asin(MathUtils.clamp(
      (waterLevel + 0.26 - this.focus.y) / Math.max(this.distance,input.distance), -1, 1))
    const pitch = Math.max(this.pitch,minPitch)
    const horizontal = Math.cos(pitch)
    this.direction.set(Math.sin(this.yaw) * horizontal, Math.sin(pitch), Math.cos(this.yaw) * horizontal)

    // Retract immediately at walls, then ease back out when clear.
    const hit = world.castShape(this.focus, this.rotation, this.direction, this.sphere,
      0, Math.max(this.distance, input.distance), true, undefined, undefined, undefined, player)
    this.distance = MathUtils.damp(this.distance, input.distance, 9, dt)
    if (hit) this.distance = Math.min(this.distance, Math.max(0.01, hit.time_of_impact - 0.03))
    camera.position.copy(this.focus).addScaledVector(this.direction, this.distance)
    camera.lookAt(this.focus)
  }
}
