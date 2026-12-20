import React from 'react';

export default function MascotModel({ sourceScene }) {
  const model = React.useMemo(() => {
    const clone = sourceScene.clone(true);
    clone.traverse(object => {
      if (object.name.startsWith('ACC_') || object.name.startsWith('ANCHOR_')) object.visible = false;
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.material = Array.isArray(object.material)
        ? object.material.map(material => material.clone())
        : object.material.clone();
    });
    return clone;
  }, [sourceScene]);

  React.useEffect(() => () => {
    model.traverse(object => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    });
  }, [model]);

  return (
    <group>
      <primitive object={model} dispose={null} />
    </group>
  );
}
