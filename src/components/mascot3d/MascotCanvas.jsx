import React from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Box3, Vector3 } from 'three';
import AccessoryModel from './AccessoryModel';
import MascotModel from './MascotModel';

function modelBounds(scene, aspect, view, design) {
  const bounds = new Box3();
  scene.updateMatrixWorld(true);
  scene.traverse(object => {
    if (!object.isMesh) return;
    let parent = object;
    while (parent) {
      if (parent.name.startsWith('ANCHOR_')) return;
      parent = parent.parent;
    }
    bounds.expandByObject(object);
  });
  if (bounds.isEmpty()) bounds.set(new Vector3(-0.7, 0, -0.5), new Vector3(0.7, 2.9, 0.5));
  design.items.forEach(item => {
    const position = new Vector3(...(item.position || [0, 0, 0]));
    const radius = Math.max(0.35, Math.abs(item.scale || 1) * 0.55);
    bounds.expandByPoint(position.clone().addScalar(radius));
    bounds.expandByPoint(position.clone().addScalar(-radius));
  });

  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const horizontalSize = view === 'left' || view === 'right'
    ? size.z
    : view === 'top'
      ? Math.max(size.x, size.z)
      : size.x;
  const fittedHeight = Math.max(size.y, horizontalSize / Math.max(aspect, 0.5));
  return { center, distance: (fittedHeight / 2 / Math.tan((36 * Math.PI / 180) / 2)) * 1.2 };
}

function cameraPosition(view, zoom, center, distance) {
  const directions = {
    perspective: new Vector3(0.5, 0.22, 1),
    front: new Vector3(0, 0, 1),
    back: new Vector3(0, 0, -1),
    left: new Vector3(-1, 0, 0),
    right: new Vector3(1, 0, 0),
    top: new Vector3(0, 1, 0)
  };
  const direction = (directions[view] || directions.perspective).normalize();
  return center.clone().addScaledVector(direction, distance * zoom);
}

function CameraPreset({ sourceScene, design, view, interactive, zoom }) {
  const { camera, invalidate, size } = useThree();
  const controls = React.useRef(null);

  React.useEffect(() => {
    const { center, distance } = modelBounds(sourceScene, size.width / size.height, view, design);
    camera.position.copy(cameraPosition(view, zoom, center, distance));
    camera.up.set(0, 1, 0);
    if (view === 'top') camera.up.set(0, 0, -1);
    camera.lookAt(center);
    controls.current?.target.copy(center);
    controls.current?.update();
    invalidate();
  }, [camera, design, invalidate, sourceScene, size.height, size.width, view, zoom]);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={interactive}
      enablePan
      enableRotate
      enableZoom
      enableDamping
      dampingFactor={0.08}
      minDistance={2.5}
      maxDistance={12}
      maxPolarAngle={Math.PI * 0.92}
    />
  );
}

function CanvasRegistration({ onCanvasReady, view }) {
  const { gl } = useThree();
  React.useEffect(() => {
    onCanvasReady?.(gl.domElement, view);
    return () => onCanvasReady?.(null, view);
  }, [gl, onCanvasReady, view]);
  return null;
}

function ModelScene({
  sourceScene,
  design,
  view,
  cameraZoom,
  interactive,
  transformMode,
  activeAccessoryId,
  onAccessorySelect,
  onAccessoryTransformStart,
  onAccessoryTransform,
  onAccessoryLoadError,
  onCanvasReady
}) {
  return (
    <>
      <color attach="background" args={['#fbf8fb']} />
      <ambientLight intensity={0.78} />
      <hemisphereLight intensity={0.65} color="#fff4fa" groundColor="#d7c6d9" />
      <directionalLight position={[4, 7, 5]} intensity={1.35} />
      <directionalLight position={[-4, 3, -4]} intensity={0.55} color="#e5d7f0" />
      <gridHelper args={[10, 20, '#d6c6d6', '#eee5ee']} position={[0, 0.015, 0]} />
      <CameraPreset sourceScene={sourceScene} design={design} view={view} interactive={interactive} zoom={cameraZoom} />
      <CanvasRegistration onCanvasReady={onCanvasReady} view={view} />
      <MascotModel sourceScene={sourceScene} />
      {design.items.map(item => (
        <AccessoryModel
          key={item.design_item_id}
          sourceScene={sourceScene}
          item={item}
          selected={item.design_item_id === activeAccessoryId}
          editable={interactive}
          transformMode={transformMode}
          onSelect={itemId => onAccessorySelect(itemId, view)}
          onTransformStart={onAccessoryTransformStart}
          onTransform={onAccessoryTransform}
          onLoadError={onAccessoryLoadError}
        />
      ))}
    </>
  );
}

export default function MascotCanvas({
  sourceScene,
  design,
  view = 'perspective',
  cameraZoom = 1,
  interactive = true,
  transformMode = 'translate',
  activeAccessoryId,
  onAccessorySelect,
  onAccessoryTransformStart,
  onAccessoryTransform,
  onAccessoryLoadError,
  onCanvasReady
}) {
  return (
    <Canvas
      camera={{ position: [4, 3.2, 6], fov: 36, near: 0.1, far: 100 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true }}
      fallback={<div className="studio3d-canvas-error">Trình duyệt không hỗ trợ hiển thị WebGL.</div>}
      onPointerMissed={() => onAccessorySelect('', view)}
    >
      <ModelScene
        sourceScene={sourceScene}
        design={design}
        view={view}
        cameraZoom={cameraZoom}
        interactive={interactive}
        transformMode={transformMode}
        activeAccessoryId={activeAccessoryId}
        onAccessorySelect={onAccessorySelect}
        onAccessoryTransformStart={onAccessoryTransformStart}
        onAccessoryTransform={onAccessoryTransform}
        onAccessoryLoadError={onAccessoryLoadError}
        onCanvasReady={onCanvasReady}
      />
    </Canvas>
  );
}
