import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

// The sky round the map: the fog's colour at the horizon, so the far ground melts into it, a deeper blue
// overhead, and darker again below, where the map ends. It is drawn first, behind everything, and moves with
// the camera.
const vertexShader = `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const fragmentShader = `
  uniform vec3 horizon;
  uniform vec3 zenith;
  uniform vec3 below;
  varying vec3 vDirection;
  void main() {
    float h = normalize(vDirection).y;
    vec3 color = mix(horizon, zenith, pow(smoothstep(0.02, 0.9, h), 0.75));
    color = mix(color, below, smoothstep(-0.05, -0.8, h));
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export default function Sky({ horizon, zenith = '#5d93c4', below = '#8fb0c6' }: { horizon: string; zenith?: string; below?: string }) {
  const dome = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => dome.current?.position.copy(camera.position))
  // Made once: the page round it is drawn again often
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          horizon: { value: new THREE.Color(horizon) },
          zenith: { value: new THREE.Color(zenith) },
          below: { value: new THREE.Color(below) },
        },
        vertexShader,
        fragmentShader,
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    [horizon, zenith, below],
  )
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh ref={dome} renderOrder={-1000} frustumCulled={false} raycast={() => null} material={material}>
      <sphereGeometry args={[100, 32, 24]} />
    </mesh>
  )
}
