// Where the camera is, for the Position box. It changes up to ten times a second while the camera moves, so
// it is kept out of the page's state: only the box that shows it is redrawn, not the page.
import { useSyncExternalStore } from 'react'

export interface CameraReadout {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
}

let current: CameraReadout = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }
const listeners = new Set<() => void>()

export function setCameraReadout(next: CameraReadout) {
  current = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const useCameraReadout = () => useSyncExternalStore(subscribe, () => current)

// Whether the camera is flying by itself, for the Controls box
let auto = false
export function setCameraAuto(next: boolean) {
  if (auto === next) return
  auto = next
  listeners.forEach((listener) => listener())
}
export const useCameraAuto = () => useSyncExternalStore(subscribe, () => auto)
