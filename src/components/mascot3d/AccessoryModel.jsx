import React from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import { TransformControls } from '@react-three/drei';
import {
  loadMascot3DAccessory,
  releaseMascot3DAccessory
} from '../../services/mascot3dService';

function colorMaterials(object, selectedColor, colorMaterialsToChange = []) {
  object.traverse(child => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    child.material = Array.isArray(child.material)
      ? child.material.map(material => material.clone())
      : child.material.clone();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach(material => {
      if (selectedColor !== 'native' && colorMaterialsToChange.includes(material.name)) {
        material.color?.set(selectedColor);
        material.needsUpdate = true;
      }
    });
  });
}

export default function AccessoryModel({
  sourceScene,
  item,
  selected,
  editable,
  transformMode,
  onSelect,
  onTransformStart,
  onTransform,
  onLoadError
}) {
  const groupRef = React.useRef(null);
  const [object, setObject] = React.useState(null);
  const [externalScene, setExternalScene] = React.useState(null);
  React.useEffect(() => {
    let active = true;
    setExternalScene(null);
    if (!item.model_url_3d) return undefined;
    loadMascot3DAccessory(item.model_url_3d)
      .then(gltf => {
        if (active) setExternalScene(gltf.scene);
      })
      .catch(error => {
        if (active) onLoadError?.(item.design_item_id, error);
      });
    return () => {
      active = false;
      releaseMascot3DAccessory(item.model_url_3d);
    };
  }, [item.design_item_id, item.model_url_3d, onLoadError]);

  const accessory = React.useMemo(() => {
    const externalSource = externalScene?.getObjectByName(item.model_group)
      || (item.model_url_3d ? externalScene : null);
    const source = externalSource || (item.model_group ? sourceScene.getObjectByName(item.model_group) : null);
    if (!source) return null;
    if (!externalSource) {
      sourceScene.updateMatrixWorld(true);
      source.updateWorldMatrix(true, false);
    }

    const clone = source.clone(true);
    clone.matrixAutoUpdate = true;
    clone.matrix.identity();
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    colorMaterials(clone, item.selected_color || 'native', item.color_material_names);
    clone.visible = true;
    return {
      clone,
      position: externalSource ? [0, 0, 0] : source.getWorldPosition(new Vector3()).toArray(),
      rotation: externalSource
        ? [0, 0, 0]
        : new Euler().setFromQuaternion(source.getWorldQuaternion(new Quaternion())).toArray().slice(0, 3),
      scale: externalSource ? 1 : source.getWorldScale(new Vector3()).x
    };
  }, [
    externalScene,
    item.color_material_names,
    item.model_group,
    item.model_url_3d,
    item.selected_color,
    sourceScene
  ]);

  React.useEffect(() => () => {
    accessory?.clone.traverse(child => {
      if (!child.isMesh) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach(material => material.dispose());
    });
  }, [accessory]);

  const setGroupRef = React.useCallback(node => {
    groupRef.current = node;
    if (node) setObject(node);
  }, []);

  const saveTransform = React.useCallback(() => {
    const node = groupRef.current;
    if (!node) return;
    onTransform(item.design_item_id, {
      position: node.position.toArray(),
      rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
      scale: node.scale.x
    });
  }, [item.design_item_id, onTransform]);

  const keepScaleUniform = React.useCallback(event => {
    if (transformMode !== 'scale') return;
    const node = event.target.object;
    const axis = event.target.axis;
    const axisValue = typeof axis === 'string' && /^[XYZ]$/.test(axis)
      ? node.scale[axis.toLowerCase()]
      : (node.scale.x + node.scale.y + node.scale.z) / 3;
    node.scale.setScalar(Math.max(0.1, axisValue));
  }, [transformMode]);

  if (!accessory) return null;

  return (
    <>
      <group
        ref={setGroupRef}
        position={item.position || accessory.position}
        rotation={item.rotation || accessory.rotation}
        scale={item.scale || accessory.scale}
        onClick={event => {
          event.stopPropagation();
          onSelect(item.design_item_id);
        }}
      >
        <primitive object={accessory.clone} dispose={null} />
      </group>
      {selected && editable && object && (
        <TransformControls
          object={object}
          mode={transformMode}
          space="local"
          onMouseDown={onTransformStart}
          onMouseUp={saveTransform}
          onObjectChange={keepScaleUniform}
        />
      )}
    </>
  );
}
