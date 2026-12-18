import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

function HolographicPass() {
  const groupRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const jamWaveRef = useRef<THREE.Mesh>(null);

  // Procedural wireframe alpine ridge
  const terrainGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(5.2, 5.2, 28, 28);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const ridge =
        Math.sin(x * 1.35) * Math.cos(z * 1.1) * 0.48 +
        Math.sin(x * 2.6 + z * 1.8) * 0.16 +
        Math.exp(-(x * x + z * z) * 0.18) * 0.55;
      pos.setY(i, ridge - 0.55);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Glowing Pink convoy trajectory ribbon
  const trajectoryGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      const x = Math.cos(t) * 1.75;
      const z = Math.sin(t) * 1.35;
      const y = Math.sin(t * 2) * 0.24 + 0.15;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    return new THREE.TubeGeometry(curve, 96, 0.032, 8, true);
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      // Gentle auto-rotation + mouse parallax
      const targetRotY = t * 0.14 + state.pointer.x * 0.35;
      const targetRotX = 0.22 - state.pointer.y * 0.2;
      groupRef.current.rotation.y += (targetRotY - groupRef.current.rotation.y) * Math.min(1, delta * 3);
      groupRef.current.rotation.x += (targetRotX - groupRef.current.rotation.x) * Math.min(1, delta * 3);
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.28;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x -= delta * 0.22;
    }
    if (jamWaveRef.current) {
      const pulse = (t * 0.55) % 1;
      const scale = 0.4 + pulse * 2.2;
      jamWaveRef.current.scale.set(scale, scale, 1);
      const mat = jamWaveRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - pulse) * 0.55;
    }
  });

  return (
    <group ref={groupRef}>
      {/* Deep Eggplant wireframe alpine ridge */}
      <mesh geometry={terrainGeo}>
        <meshBasicMaterial color="#3B0D5E" wireframe transparent opacity={0.34} />
      </mesh>

      {/* Subtle translucent core globe/beacon */}
      <mesh position={[0, 0.15, 0]}>
        <icosahedronGeometry args={[0.58, 2]} />
        <meshBasicMaterial color="#2D0A4E" wireframe transparent opacity={0.22} />
      </mesh>

      {/* Concentric orbital satellite rings */}
      <mesh ref={ring1Ref} rotation={[Math.PI / 2.4, 0.2, 0]}>
        <torusGeometry args={[2.15, 0.012, 12, 96]} />
        <meshBasicMaterial color="#3B0D5E" transparent opacity={0.42} />
      </mesh>
      <mesh ref={ring2Ref} rotation={[Math.PI / 3, -0.45, 0]}>
        <torusGeometry args={[2.45, 0.01, 12, 96]} />
        <meshBasicMaterial color="#EC4899" transparent opacity={0.35} />
      </mesh>

      {/* Glowing Pink EKF Convoy Trajectory */}
      <mesh geometry={trajectoryGeo}>
        <meshBasicMaterial color="#EC4899" />
      </mesh>

      {/* Pulsing Sunset Orange EW Jamming Wave Ring */}
      <mesh ref={jamWaveRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.35, 0]}>
        <ringGeometry args={[0.92, 1.0, 64]} />
        <meshBasicMaterial color="#F97316" side={THREE.DoubleSide} transparent opacity={0.5} />
      </mesh>
    </group>
  );
}

export default function Hero3DScene() {
  return (
    <div className="relative h-[360px] w-full sm:h-[430px] lg:h-[480px]">
      <Canvas
        camera={{ position: [0, 2.2, 5.4], fov: 42 }}
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.1} />
        <HolographicPass />
      </Canvas>
    </div>
  );
}
