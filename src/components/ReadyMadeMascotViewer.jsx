import React from 'react';
import { Canvas } from '@react-three/fiber';
import { Bounds, Center, Html, OrbitControls, useGLTF } from '@react-three/drei';

function ReadyMadeModel({ modelUrl }) {
  const { scene } = useGLTF(modelUrl);
  const model = React.useMemo(() => scene.clone(true), [scene]);
  return (
    <Bounds fit clip observe margin={1.25}>
      <Center>
        <primitive object={model} />
      </Center>
    </Bounds>
  );
}

class ModelErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function ReadyMadeMascotViewer({ modelUrl, onError }) {
  return (
    <Canvas
      camera={{ position: [0, 1.6, 4], fov: 36, near: 0.1, far: 100 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
      fallback={<div className="grid h-full place-items-center text-sm text-[#897e8f]">WebGL không được hỗ trợ.</div>}
    >
      <color attach="background" args={['#fbf8fb']} />
      <ambientLight intensity={0.85} />
      <hemisphereLight intensity={0.7} color="#fff4fa" groundColor="#d7c6d9" />
      <directionalLight position={[4, 7, 5]} intensity={1.3} />
      <ModelErrorBoundary onError={onError}>
        <React.Suspense fallback={<Html center>Đang tải mô hình 3D...</Html>}>
          <ReadyMadeModel modelUrl={modelUrl} />
        </React.Suspense>
      </ModelErrorBoundary>
      <OrbitControls enableDamping enablePan={false} enableRotate enableZoom minDistance={1.5} maxDistance={10} />
    </Canvas>
  );
}
