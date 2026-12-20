import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  Eye,
  Maximize2,
  Move,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  ShoppingBag,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { Euler, Quaternion, Vector3 } from 'three';
import MascotCanvas from '../components/mascot3d/MascotCanvas';
import {
  accessoryCategories,
  getAccessoryAttachment,
  getAccessoryCompatibleMascots,
  getAccessoryModel,
  getAccessoryModelGroup
} from '../data/mascot3dCatalog';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import { productService } from '../services/productService';
import { mascot3dAdminService } from '../services/mascot3dAdminService';
import {
  mascot3dModelUrl,
  loadMascot3DModel,
  mascot3dDesignService,
  releaseMascot3DModel
} from '../services/mascot3dService';
import '../styles/mascot3d.css';

const viewOptions = [
  { id: 'front', label: 'Trước', icon: '◉' },
  { id: 'back', label: 'Sau', icon: '◎' },
  { id: 'left', label: 'Trái', icon: '◀' },
  { id: 'right', label: 'Phải', icon: '▶' },
  { id: 'top', label: 'Trên', icon: '⌃' },
  { id: 'perspective', label: 'Phối cảnh', icon: '◇' }
];
const paletteTabs = [
  { id: 'character', label: 'Nhân vật', icon: '✿' },
  { id: 'outfits', label: 'Trang phục', icon: '👕' },
  { id: 'accessories', label: 'Phụ kiện', icon: '✦' }
];
const outfitCategoryIds = new Set([
  'mascot-outfits', 'mascot-shirt', 'mascot-hoodie', 'mascot-jacket',
  'mascot-overalls', 'mascot-dress'
]);
const isOutfitProduct = product => product.category === 'outfit' || outfitCategoryIds.has(product.category_id);
function initialDesign(characterId, characters = []) {
  const character = characters.find(item => item.id === characterId) || characters[0];
  if (!character) {
    return {
      id: '',
      name: '',
      model_asset: '',
      mascot_id: '',
      items: [],
      total: 0,
      basePrice: 0,
      preview_image: '',
      view_previews: {}
    };
  }
  return {
    id: '',
    name: `${character.name} của mình`,
    model_asset: character.modelAsset,
    mascot_id: character.id,
    items: [],
    total: character.price,
    basePrice: character.price,
    preview_image: '',
    view_previews: {}
  };
}

function accessoryLayer(product, colorValue, sourceScene, mascotId, characters = []) {
  const model = getAccessoryModel(product);
  const attachment = getAccessoryAttachment(product, mascotId);
  const modelGroup = getAccessoryModelGroup(product, mascotId);
  const placementNode = attachment
    && sourceScene?.getObjectByName(attachment.group || attachment.anchor);
  if (!model || !placementNode) return null;
  sourceScene.updateMatrixWorld(true);
  placementNode.updateWorldMatrix(true, false);
  const worldPosition = placementNode.getWorldPosition(new Vector3());
  const worldRotation = placementNode.getWorldQuaternion(new Quaternion());
  worldPosition.add(new Vector3(...(attachment.offset || [0, 0, 0])).applyQuaternion(worldRotation));
  worldRotation.multiply(new Quaternion().setFromEuler(new Euler(...(attachment.rotation || [0, 0, 0]))));
  const position = worldPosition.toArray();
  const rotation = new Euler().setFromQuaternion(worldRotation).toArray().slice(0, 3);
  const scale = placementNode.getWorldScale(new Vector3()).x
    * Number(attachment.scale || 1)
    * Number(product.default_scale_3d || 1);
  const variant = product.available_colors?.find(color => color.value === colorValue);
  return {
    design_item_id: globalThis.crypto?.randomUUID?.() || `d3i-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    product_id: product.product_id || product.id,
    variant_id: variant?.variant_id || product.variant_id,
    component_id: product.component_id,
    name: product.name,
    category_id: product.category_id,
    model_group: modelGroup,
    model_url_3d: model.model_url_3d,
    attachment_points_3d: model.attachment_points_3d,
    attachment_anchor_3d: attachment.anchor || '',
    color_material_names: product.color_material_names || [],
    position,
    rotation,
    scale: Number(scale || 1),
    default_position: [...position],
    default_rotation: [...rotation],
    default_scale: Number(scale || 1),
    selected_color: colorValue || product.default_color || 'native',
    quantity: 1,
    unit_price: Number(variant?.price ?? product.price ?? 0),
    image_url: product.image_url || product.image,
    available_colors: product.available_colors || [],
    compatible_mascot_ids_3d: getAccessoryCompatibleMascots(product, characters).map(character => character.id)
  };
}

function migrateAccessoryItem(item, sourceScene, mascotId, characters = []) {
  const modelGroup = item.model_group || getAccessoryModelGroup(item, mascotId);
  const attachment = getAccessoryAttachment(item, mascotId);
  if (!modelGroup || !attachment
    || !getAccessoryCompatibleMascots(item, characters).some(character => character.id === mascotId)) return null;
  const placementNode = sourceScene.getObjectByName(attachment.group || attachment.anchor);
  if (!placementNode) return null;
  const model = getAccessoryModel(item);
  if (item.position && item.rotation && item.scale) {
    const migrated = {
      ...item,
      model_group: modelGroup,
      model_url_3d: item.model_url_3d || model?.model_url_3d,
      attachment_points_3d: item.attachment_points_3d || model?.attachment_points_3d,
      attachment_anchor_3d: attachment.anchor || item.attachment_anchor_3d || ''
    };
    return Object.keys(migrated).every(key => migrated[key] === item[key]) ? item : migrated;
  }
  sourceScene.updateMatrixWorld(true);
  placementNode.updateWorldMatrix(true, false);
  const quaternion = placementNode.getWorldQuaternion(new Quaternion());
  const positionVector = placementNode.getWorldPosition(new Vector3());
  positionVector.add(new Vector3(...(attachment.offset || [0, 0, 0])).applyQuaternion(quaternion));
  quaternion.multiply(new Quaternion().setFromEuler(new Euler(...(attachment.rotation || [0, 0, 0]))));
  const position = positionVector.toArray();
  const rotation = new Euler().setFromQuaternion(quaternion).toArray().slice(0, 3);
  const scale = placementNode.getWorldScale(new Vector3()).x * Number(attachment.scale || 1);
  return {
    ...item,
    model_group: modelGroup,
    model_url_3d: item.model_url_3d || model?.model_url_3d,
    attachment_points_3d: item.attachment_points_3d || model?.attachment_points_3d,
    attachment_anchor_3d: attachment.anchor || '',
    position,
    rotation,
    scale,
    default_position: [...position],
    default_rotation: [...rotation],
    default_scale: scale
  };
}

function previewData(canvas) {
  if (!canvas) return '';
  const thumbnail = document.createElement('canvas');
  thumbnail.width = 360;
  thumbnail.height = 360;
  const context = thumbnail.getContext('2d');
  if (!context) throw new Error('Không thể tạo ảnh xem trước từ canvas 3D.');
  context.fillStyle = '#fbf8fb';
  context.fillRect(0, 0, thumbnail.width, thumbnail.height);
  context.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
  return thumbnail.toDataURL('image/jpeg', 0.82);
}

export default function Studio3D() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const addToCart = useShopStore(state => state.add);
  const notify = useShopStore(state => state.notify);
  const canvasRefs = React.useRef({});
  const historyRef = React.useRef([]);
  const futureRef = React.useRef([]);
  const processedAccessoryRef = React.useRef('');
  const failedAccessoryModelsRef = React.useRef(new Set());
  const designItemsRef = React.useRef([]);
  const initialDesignIdRef = React.useRef(params.get('id'));
  const designReadyRef = React.useRef(false);
  const preserveLegacyDraftRef = React.useRef(false);
  const [mascot3dCharacters, setMascot3dCharacters] = React.useState([]);
  const [mascotCatalogReady, setMascotCatalogReady] = React.useState(false);
  const [mascotCatalogError, setMascotCatalogError] = React.useState('');
  const [design, setDesign] = React.useState(() => initialDesign('', []));
  const selectedCharacter = mascot3dCharacters.find(item => item.id === design.mascot_id) || mascot3dCharacters[0] || null;
  const modelAsset = selectedCharacter?.modelUrl || design.model_asset || selectedCharacter?.modelAsset || '';
  const [savedDesigns, setSavedDesigns] = React.useState([]);
  const [designReady, setDesignReady] = React.useState(false);
  const [sourceScene, setSourceScene] = React.useState(null);
  const [loadedModelAsset, setLoadedModelAsset] = React.useState('');
  const [modelLoading, setModelLoading] = React.useState(true);
  const [modelError, setModelError] = React.useState('');
  const [retry, setRetry] = React.useState(0);
  const [products, setProducts] = React.useState([]);
  const [catalogError, setCatalogError] = React.useState('');
  const [activePalette, setActivePalette] = React.useState('accessories');
  const [activeCategory, setActiveCategory] = React.useState(accessoryCategories[0]?.id || '');
  const [activeView, setActiveView] = React.useState('perspective');
  const [showFourViews, setShowFourViews] = React.useState(false);
  const [activeAccessoryId, setActiveAccessoryId] = React.useState('');
  const [transformMode, setTransformMode] = React.useState('translate');
  const [cameraZoom, setCameraZoom] = React.useState(1);
  const [saved, setSaved] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    mascot3dAdminService.listMascots({ purpose: 'studio' })
      .then(characters => {
        const available = characters.filter(character => (
          character.active !== false
          && ['studio', 'both'].includes(character.available_in)
        ));
        if (active) {
          setMascot3dCharacters(available);
          setMascotCatalogError(available.length ? '' : 'Chưa có mascot khả dụng cho Studio 3D.');
        }
      })
      .catch(error => {
        if (active) setMascotCatalogError(error.message || 'Không thể tải danh sách mascot.');
      })
      .finally(() => {
        if (active) setMascotCatalogReady(true);
      });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    if (!modelAsset) {
      setModelLoading(false);
      return undefined;
    }
    let active = true;
    setModelLoading(true);
    setModelError('');
    setSourceScene(null);
    setLoadedModelAsset('');
    loadMascot3DModel(modelAsset)
      .then(gltf => {
        if (active) {
          setSourceScene(gltf.scene);
          setLoadedModelAsset(modelAsset);
        }
      })
      .catch(error => {
        if (active && error.name !== 'AbortError') {
          setModelError(error.message || 'Không thể tải mô hình Mascot 3D.');
        }
      })
      .finally(() => {
        if (active) setModelLoading(false);
      });
    return () => {
      active = false;
      releaseMascot3DModel(modelAsset);
    };
  }, [modelAsset, retry]);

  React.useEffect(() => {
    let active = true;
    mascot3dAdminService.listStudioProducts()
      .then(result => {
        if (active) setProducts(result);
      })
      .catch(error => {
        if (active) setCatalogError(error.message || 'Không thể tải sản phẩm 3D.');
      });
    return () => { active = false; };
  }, []);
  const selectAccessory = React.useCallback((itemId, view) => {
    setActiveAccessoryId(itemId);
    if (showFourViews) setActiveView(view);
  }, [showFourViews]);

  React.useEffect(() => {
    if (!mascotCatalogReady || designReadyRef.current) return;
    designReadyRef.current = true;
    const designId = initialDesignIdRef.current;
    const restore = async () => {
      try {
        const loadedDesign = designId
          ? await mascot3dDesignService.getRemote(designId)
          : mascot3dDesignService.readDraft();
        if (loadedDesign) {
          const character = mascot3dCharacters.find(item => (
            item.id === loadedDesign.mascot_id
            || item.modelAsset === loadedDesign.model_asset
            || item.modelUrl === loadedDesign.model_asset
          ));
          if (character) {
            setDesign({
              ...initialDesign(character.id, mascot3dCharacters),
              ...loadedDesign,
              mascot_id: character.id,
              model_asset: character.modelAsset
            });
          } else {
            preserveLegacyDraftRef.current = true;
            notify('Thiết kế đã lưu tham chiếu mascot không còn khả dụng; dữ liệu thiết kế được giữ nguyên.');
          }
        } else if (designId) {
          notify('Không tìm thấy thiết kế 3D đã lưu.');
        } else if (mascot3dCharacters.length) {
          setDesign(initialDesign(mascot3dCharacters[0].id, mascot3dCharacters));
        }
      } catch (error) {
        notify(error.message || 'Không thể tải thiết kế 3D đã lưu.');
      } finally {
        setDesignReady(true);
      }
    };
    restore();
  }, [mascot3dCharacters, mascotCatalogReady, notify]);

  React.useEffect(() => {
    if (!mascotCatalogReady) return undefined;
    let active = true;
    mascot3dDesignService.listRemote()
      .then(designs => { if (active) setSavedDesigns(designs); })
      .catch(error => {
        if (active) notify(error.message || 'Không thể tải thiết kế đã lưu.');
      });
    return () => { active = false; };
  }, [mascotCatalogReady, notify]);

  React.useEffect(() => {
    if (!designReady || !sourceScene || loadedModelAsset !== modelAsset || !design.items.length) return;
    const restoredItems = design.items
      .map(item => migrateAccessoryItem(item, sourceScene, design.mascot_id, mascot3dCharacters))
      .filter(Boolean);
    if (restoredItems.length !== design.items.length || restoredItems.some((item, index) => item !== design.items[index])) {
      setDesign(previous => ({ ...previous, items: restoredItems }));
      if (restoredItems.length !== design.items.length) {
        notify('Một số sản phẩm trong thiết kế cũ không còn mô hình 3D tương thích và đã được gỡ.');
      }
    }
  }, [design.items, design.mascot_id, designReady, loadedModelAsset, mascot3dCharacters, modelAsset, notify, sourceScene]);

  React.useEffect(() => {
    const accessoryId = params.get('accessory') || params.get('product_id');
    if (!designReady || !sourceScene || loadedModelAsset !== modelAsset || !accessoryId || !products.length || processedAccessoryRef.current === accessoryId) return;
    const product = products.find(item => (
      item.product_id === accessoryId || item.id === accessoryId || item.component_id === accessoryId
    ));
    const compatibleCharacters = product
      ? getAccessoryCompatibleMascots(product, mascot3dCharacters)
      : [];
    if (!product) {
      processedAccessoryRef.current = accessoryId;
      notify('Không tìm thấy phụ kiện hoặc sản phẩm đã bị ẩn.');
    } else if (!compatibleCharacters.length) {
      processedAccessoryRef.current = accessoryId;
      notify('Sản phẩm chưa hỗ trợ thử 3D');
    } else if (!compatibleCharacters.some(character => character.id === design.mascot_id)) {
      const character = compatibleCharacters[0];
      const compatibleItems = design.items.filter(item => (
        getAccessoryCompatibleMascots(item, mascot3dCharacters).some(value => value.id === character.id)
      )).map(item => migrateAccessoryItem({
        ...item,
        position: undefined,
        rotation: undefined,
        scale: undefined
      }, sourceScene, character.id, mascot3dCharacters)).filter(Boolean);
      const removedCount = design.items.length - compatibleItems.length;
      setDesign(previous => ({
        ...previous,
        mascot_id: character.id,
        model_asset: character.modelAsset,
        basePrice: character.price,
        name: previous.name === `${selectedCharacter.name} của mình` ? `${character.name} của mình` : previous.name,
        items: compatibleItems
      }));
      setActiveAccessoryId('');
      setActivePalette(product.category === 'outfit' ? 'outfits' : 'accessories');
      if (removedCount) notify(`${removedCount} sản phẩm không tương thích đã được gỡ khỏi thiết kế.`);
      return;
    } else if (!getAccessoryAttachment(product, design.mascot_id)
      || !sourceScene.getObjectByName(
        getAccessoryAttachment(product, design.mascot_id).group
        || getAccessoryAttachment(product, design.mascot_id).anchor
      )) {
      processedAccessoryRef.current = accessoryId;
      notify('Sản phẩm chưa hỗ trợ thử 3D');
    } else {
      processedAccessoryRef.current = accessoryId;
      addProductAccessory(product, params.get('color') || params.get('variant'));
      setActivePalette(product.category === 'outfit' ? 'outfits' : 'accessories');
    }
    const nextParams = new URLSearchParams(params);
    ['accessory', 'product_id', 'color', 'variant'].forEach(key => nextParams.delete(key));
    setParams(nextParams, { replace: true });
  }, [design.mascot_id, designReady, loadedModelAsset, mascot3dCharacters, modelAsset, params, products, setParams, sourceScene]);

  React.useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (!designReady || preserveLegacyDraftRef.current) return;
      try {
        mascot3dDesignService.saveDraft(design);
      } catch (error) {
        notify(error.message || 'Không thể tự lưu bản nháp 3D.');
      }
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [design, designReady, notify]);

  const updateDesign = updater => {
    const nextDesign = typeof updater === 'function' ? updater(design) : updater;
    historyRef.current = [...historyRef.current.slice(-29), design];
    futureRef.current = [];
    setDesign(nextDesign);
    setSaved(false);
  };

  const openSavedDesign = async id => {
    if (!id) return;
    let savedDesign;
    try {
      savedDesign = await mascot3dDesignService.getRemote(id);
    } catch (error) {
      notify(error.message || 'Không thể tải thiết kế đã lưu.');
      return;
    }
    if (!savedDesign) {
      notify('Không tìm thấy thiết kế 3D đã lưu.');
      return;
    }
    const character = mascot3dCharacters.find(item => (
      item.id === savedDesign.mascot_id || item.modelAsset === savedDesign.model_asset || item.modelUrl === savedDesign.model_asset
    ));
    if (!character) {
      preserveLegacyDraftRef.current = true;
      notify('Thiết kế này vẫn được lưu, nhưng mascot cũ không còn mô hình để mở. Dữ liệu thiết kế không bị thay đổi.');
      return;
    }
    historyRef.current = [...historyRef.current.slice(-29), design];
    futureRef.current = [];
    setDesign({
      ...initialDesign(character.id, mascot3dCharacters),
      ...savedDesign,
      mascot_id: character.id,
      model_asset: character.modelAsset
    });
    setActiveAccessoryId('');
    setSaved(true);
    notify('Đã mở thiết kế Mascot 3D.');
  };

  const addProductAccessory = (product, requestedColor) => {
    if (!product.customizable) {
      notify('Sản phẩm chưa hỗ trợ thử 3D');
      return;
    }
    const compatibleCharacters = getAccessoryCompatibleMascots(product, mascot3dCharacters);
    const modelGroup = getAccessoryModelGroup(product, design.mascot_id);
    const attachment = getAccessoryAttachment(product, design.mascot_id);
    if (!modelGroup || !attachment
      || !sourceScene?.getObjectByName(attachment.group || attachment.anchor)) {
      notify('Sản phẩm chưa hỗ trợ thử 3D');
      return;
    }
    if (!compatibleCharacters.some(character => character.id === design.mascot_id)) {
      const names = compatibleCharacters.map(character => character.name).join(', ');
      notify(`${product.name} chỉ tương thích với ${names || 'nhân vật khác'}.`);
      return;
    }
    if (!(product.stock_quantity ?? product.stock)) {
      notify(`${product.name} hiện đã hết hàng.`);
      return;
    }
    const existing = design.items.find(item => item.product_id === (product.product_id || product.id));
    if (existing) {
      setActiveAccessoryId(existing.design_item_id);
      notify(`${product.name} đã có trong thiết kế.`);
      return;
    }
    const selectedColor = product.available_colors?.some(color => color.value === requestedColor)
      ? requestedColor
      : product.default_color || product.available_colors?.[0]?.value;
    const item = accessoryLayer(product, selectedColor, sourceScene, design.mascot_id, mascot3dCharacters);
    if (!item) {
      notify('Sản phẩm chưa hỗ trợ thử 3D');
      return;
    }
    updateDesign(previous => ({ ...previous, items: [...previous.items, item] }));
    setActiveAccessoryId(item.design_item_id);
    notify(`Đã gắn ${product.name} lên Mascot 3D.`);
  };

  const updateAccessory = (itemId, changes, record = true) => {
    if (record) {
      updateDesign(previous => ({
        ...previous,
        items: previous.items.map(item => item.design_item_id === itemId ? { ...item, ...changes } : item)
      }));
      return;
    }
    setDesign(previous => ({
      ...previous,
      items: previous.items.map(item => item.design_item_id === itemId ? { ...item, ...changes } : item)
    }));
    setSaved(false);
  };

  const beginAccessoryEdit = () => {
    historyRef.current = [...historyRef.current.slice(-29), design];
    futureRef.current = [];
  };

  const handleAccessoryTransform = React.useCallback((itemId, transform) => {
    updateAccessory(itemId, transform, false);
  }, []);

  const selectCharacter = character => {
    if (character.id === design.mascot_id) return;
    const compatibleItems = design.items.filter(item => (
      getAccessoryCompatibleMascots(item, mascot3dCharacters).some(value => value.id === character.id)
    )).map(item => migrateAccessoryItem({
      ...item,
      position: undefined,
      rotation: undefined,
      scale: undefined
    }, sourceScene, character.id, mascot3dCharacters)).filter(Boolean);
    const removedCount = design.items.length - compatibleItems.length;
    updateDesign(previous => ({
      ...previous,
      mascot_id: character.id,
      model_asset: character.modelAsset,
      basePrice: character.price,
      name: previous.name === `${selectedCharacter.name} của mình` ? `${character.name} của mình` : previous.name,
      items: compatibleItems
    }));
    if (!compatibleItems.some(item => item.design_item_id === activeAccessoryId)) setActiveAccessoryId('');
    if (removedCount) notify(`${removedCount} sản phẩm không tương thích đã được gỡ khỏi thiết kế.`);
  };
  designItemsRef.current = design.items;
  const supportedProducts = products.filter(product => (
    product.customizable
    && selectedCharacter
    && getAccessoryCompatibleMascots(product, mascot3dCharacters).some(character => character.id === selectedCharacter.id)
  ));
  const visibleCategories = accessoryCategories.filter(category => (
    supportedProducts.some(product => (
      product.category_id === category.id
      && (activePalette === 'outfits' ? isOutfitProduct(product) : !isOutfitProduct(product))
    ))
  ));
  const activeCategoryForMascot = visibleCategories.some(category => category.id === activeCategory)
    ? activeCategory
    : visibleCategories[0]?.id || '';
  const visibleProducts = supportedProducts.filter(product => product.category_id === activeCategoryForMascot);
  const handleAccessoryLoadError = React.useCallback((itemId, error) => {
    if (failedAccessoryModelsRef.current.has(itemId)) return;
    failedAccessoryModelsRef.current.add(itemId);
    const item = designItemsRef.current.find(value => value.design_item_id === itemId);
    notify(`Không tải được mô hình ${item?.name || 'phụ kiện'}: ${error.message}`);
  }, [notify]);
  const selectedAccessory = design.items.find(item => item.design_item_id === activeAccessoryId);
  const accessoryTotal = design.items.reduce((sum, item) => sum + Number(item.unit_price || 0) * (item.quantity || 1), 0);
  const total = Number(selectedCharacter?.price || 0) + accessoryTotal;
  const resetAccessoryTransform = () => {
    if (!selectedAccessory) return;
    updateDesign(previous => ({
      ...previous,
      items: previous.items.map(item => item.design_item_id === selectedAccessory.design_item_id
        ? {
          ...item,
          position: [...(item.default_position || item.position || [0, 0, 0])],
          rotation: [...(item.default_rotation || item.rotation || [0, 0, 0])],
          scale: item.default_scale || item.scale || 1
        }
        : item)
    }));
  };
  const canvasReady = React.useCallback((canvas, view) => {
    if (canvas) canvasRefs.current[view] = canvas;
    else delete canvasRefs.current[view];
  }, []);

  if (!mascotCatalogReady || !designReady) {
    return <main className="container py-24 text-center text-[#897e8f]">Đang tải dữ liệu Mascot Studio 3D...</main>;
  }
  if (!mascot3dCharacters.length) {
    return (
      <main className="container py-24 text-center">
        <h1 className="heading text-3xl font-bold">Mascot Studio 3D</h1>
        <p role="alert" className="mt-4 text-sm text-[#897e8f]">{mascotCatalogError || 'Chưa có mascot khả dụng.'}</p>
        <Link to="/shop" className="mt-6 inline-block rounded-full bg-[#44364d] px-5 py-3 text-white">Quay lại cửa hàng</Link>
      </main>
    );
  }

  const undo = () => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    futureRef.current = [...futureRef.current.slice(-29), design];
    setDesign(previous);
    setSaved(false);
  };
  const redo = () => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current = [...historyRef.current.slice(-29), design];
    setDesign(next);
    setSaved(false);
  };
  const reset = () => {
    historyRef.current = [...historyRef.current.slice(-29), design];
    futureRef.current = [];
    setDesign(initialDesign(mascot3dCharacters[0]?.id, mascot3dCharacters));
    setActiveAccessoryId('');
    setActiveView('perspective');
    setCameraZoom(1);
    setSaved(false);
  };
  const resetCamera = () => {
    setCameraZoom(1);
    setActiveView('perspective');
  };
  const captureViewPreviews = () => {
    const mountedCanvases = Array.from(document.querySelectorAll('.studio3d-workspace [data-capture-view]'))
      .map(container => [container.dataset.captureView, container.querySelector('canvas')])
      .filter(([, canvas]) => Boolean(canvas));
    const canvases = mountedCanvases.length ? mountedCanvases : Object.entries(canvasRefs.current);
    return Object.fromEntries(
      canvases
      .map(([view, canvas]) => [view, previewData(canvas)])
      .filter(([, preview]) => Boolean(preview))
    );
  };

  const save = async () => {
    if (!design.name.trim()) {
      notify('Hãy đặt tên cho mascot 3D của bạn.');
      return;
    }
    setBusy(true);
    try {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const viewPreviews = captureViewPreviews();
      if (!Object.keys(viewPreviews).length) throw new Error('Chưa có khung hình 3D để tạo ảnh xem trước.');
      const savedDesign = await mascot3dDesignService.saveRemote({
        ...design,
        total,
        basePrice: selectedCharacter.price,
        preview_image: viewPreviews[activeView] || Object.values(viewPreviews)[0] || '',
        view_previews: viewPreviews,
        savedAt: new Date().toISOString()
      });
      setDesign(savedDesign);
      setSavedDesigns(await mascot3dDesignService.listRemote());
      setSaved(true);
      notify('Thiết kế Mascot 3D đã được lưu.');
    } catch (error) {
      notify(error.message || 'Không thể lưu thiết kế 3D.');
    } finally {
      setBusy(false);
    }
  };

  const buy = async () => {
    let viewPreviews;
    try {
      viewPreviews = captureViewPreviews();
    } catch (error) {
      notify(error.message || 'Không thể tạo ảnh xem trước 3D.');
      return;
    }
    const preview = viewPreviews[activeView] || Object.values(viewPreviews)[0] || design.preview_image;
    if (!preview) {
      notify('Chưa có khung hình 3D để thêm thiết kế vào giỏ.');
      return;
    }
    const cartDesign = {
      ...design,
      total,
      preview_image: preview,
      view_previews: { ...design.view_previews, ...viewPreviews }
    };
    if (!design.items.length) {
      addToCart({
        id: `design3d-${design.id || Date.now()}`,
        kind: 'design',
        name: design.name,
        price: total,
        preview_image: preview,
        design: cartDesign,
        size: '20 cm',
        qty: 1
      });
      navigate('/cart');
      return;
    }
    const inventoryError = await productService.validateInventory([{
      kind: 'design',
      qty: 1,
      design: cartDesign
    }]);
    if (inventoryError) {
      notify(inventoryError);
      return;
    }
    addToCart({
      id: `design3d-${design.id || Date.now()}`,
      kind: 'design',
      name: design.name,
      price: total,
      preview_image: preview,
      design: cartDesign,
      size: '20 cm',
      qty: 1
    });
    navigate('/cart');
  };

  const renderPalette = () => {
    if (activePalette === 'character') {
      return (
        <div className="studio3d-character-list">
          {mascot3dCharacters.map(character => (
            <button
              key={character.id}
              type="button"
              onClick={() => selectCharacter(character)}
              aria-pressed={design.mascot_id === character.id}
              className={`studio3d-choice studio3d-character-choice ${design.mascot_id === character.id ? 'studio3d-choice--selected' : ''}`}
            >
              <span
                className="studio3d-character-chip"
                role="img"
                aria-label={`Xem trước ${character.name}`}
              >
                <img src={character.thumbnailUrl} alt="" />
              </span>
              <span><b>{character.name}</b><small>{money(character.price)} · Chibi Idol 3D</small></span>
              {design.mascot_id === character.id && <Check size={16} />}
            </button>
          ))}
        </div>
      );
    }
    return (
      <>
        <div className="studio3d-category-list">
          {visibleCategories.map(category => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={activeCategoryForMascot === category.id ? 'studio3d-category studio3d-category--active' : 'studio3d-category'}
            >
              <span>{category.icon}</span>{category.name}
            </button>
          ))}
        </div>
        {catalogError && <p className="studio3d-inline-error" role="status">{catalogError}</p>}
        <div className="studio3d-product-list">
          {visibleProducts.map(product => (
            <article key={product.product_id || product.id} className="studio3d-product">
              <img src={product.image_url || product.image} alt={product.name} loading="lazy" />
              <div className="studio3d-product__content">
                <b>{product.name}</b>
                <small>{money(product.price)}</small>
                <small>{(product.stock_quantity ?? product.stock) > 0
                  ? `Còn hàng · ${(product.stock_quantity ?? product.stock)}`
                  : 'Tạm hết hàng'}</small>
                <button
                  type="button"
                  disabled={(product.stock_quantity ?? product.stock) <= 0}
                  onClick={() => addProductAccessory(product)}
                >
                  Thử trên mascot
                </button>
              </div>
            </article>
          ))}
          {!catalogError && visibleProducts.length === 0 && (
            <p className="studio3d-empty">Danh mục này hiện chưa có phụ kiện.</p>
          )}
        </div>
      </>
    );
  };

  const selectedViewLabel = viewOptions.find(view => view.id === activeView)?.label || 'Phối cảnh';

  return (
    <main className="studio3d-page">
      <div className="container py-7">
        <div className="studio3d-heading">
          <div>
            <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">IDOLMATE · 3D LAB</p>
            <h1 className="heading text-3xl md:text-4xl font-bold mt-1">Mascot Studio 3D</h1>
            <p className="text-sm text-[#817484] mt-2">Tạo một người bạn Chibi Idol trong không gian 3D.</p>
          </div>
          <Link to="/shop" className="studio3d-back-link">← Cửa hàng</Link>
        </div>

        <div className="studio3d-layout">
          <aside className="studio3d-panel studio3d-palette">
            <div className="studio3d-panel-title">
              <div><small>THƯ VIỆN</small><h2>Chất liệu sáng tạo</h2></div>
              <span className="studio3d-panel-sparkle">✦</span>
            </div>
            <nav className="studio3d-palette-tabs" aria-label="Danh mục tùy chỉnh">
              {paletteTabs.map(tab => (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setActivePalette(tab.id)}
                  aria-pressed={activePalette === tab.id}
                  className={activePalette === tab.id ? 'studio3d-palette-tab studio3d-palette-tab--active' : 'studio3d-palette-tab'}
                >
                  <span>{tab.icon}</span>{tab.label}
                </button>
              ))}
            </nav>
            <div className="studio3d-palette-content">
              {renderPalette()}
            </div>
          </aside>

          <section className="studio3d-workspace">
            <div className="studio3d-toolbar">
              <div className="studio3d-view-switch">
                <button
                  type="button"
                  aria-pressed={!showFourViews}
                  onClick={() => setShowFourViews(false)}
                  className={!showFourViews ? 'studio3d-mode-button studio3d-mode-button--active' : 'studio3d-mode-button'}
                >
                  <Eye size={14} /> Một góc
                </button>
                <button
                  type="button"
                  aria-pressed={showFourViews}
                  onClick={() => setShowFourViews(true)}
                  className={showFourViews ? 'studio3d-mode-button studio3d-mode-button--active' : 'studio3d-mode-button'}
                >
                  <Maximize2 size={14} /> Bốn góc
                </button>
              </div>
              <div className="studio3d-camera-views">
                {viewOptions.map(view => (
                  <button
                    type="button"
                    key={view.id}
                    title={`Xem ${view.label.toLowerCase()}`}
                    aria-label={`Xem ${view.label.toLowerCase()}`}
                    aria-pressed={!showFourViews && activeView === view.id}
                    onClick={() => { setActiveView(view.id); setShowFourViews(false); }}
                    className={!showFourViews && activeView === view.id ? 'studio3d-view-button studio3d-view-button--active' : 'studio3d-view-button'}
                  >
                    <span>{view.icon}</span><small>{view.label}</small>
                  </button>
                ))}
              </div>
              <div className="studio3d-zoom-controls">
                <button type="button" aria-label="Thu nhỏ" onClick={() => setCameraZoom(value => Math.min(1.45, value + 0.12))}><ZoomOut size={15} /></button>
                <button type="button" aria-label="Phóng to" onClick={() => setCameraZoom(value => Math.max(0.65, value - 0.12))}><ZoomIn size={15} /></button>
                <button type="button" aria-label="Đặt lại góc nhìn" onClick={resetCamera}><RotateCcw size={15} /></button>
              </div>
            </div>

            {modelLoading && (
              <div className="studio3d-model-state">
                <div className="studio3d-loader" />
                <b>Đang tải mô hình 3D...</b>
                <span>{selectedCharacter.name} · GLB</span>
              </div>
            )}
            {modelError && (
              <div className="studio3d-model-state studio3d-model-state--error" role="alert">
                <span className="studio3d-error-icon">!</span>
                <b>Không tải được mô hình 3D</b>
                <span>{modelError}</span>
                <button type="button" onClick={() => setRetry(value => value + 1)}>Thử tải lại</button>
              </div>
            )}
            {!modelLoading && !modelError && sourceScene && (
              showFourViews ? (
                <div className="studio3d-quad-view">
                  {['front', 'back', 'left', 'right'].map(view => (
                    <button
                      type="button"
                      key={view}
                      data-capture-view={view}
                      onClick={() => setActiveView(view)}
                      aria-pressed={activeView === view}
                      className={activeView === view ? 'studio3d-view-cell studio3d-view-cell--active' : 'studio3d-view-cell'}
                    >
                      <span className="studio3d-view-cell__label">{viewOptions.find(option => option.id === view)?.label}</span>
                      <MascotCanvas
                        sourceScene={sourceScene}
                        design={design}
                        view={view}
                        interactive={activeView === view}
                        transformMode={transformMode}
                        activeAccessoryId={activeAccessoryId}
                        onAccessorySelect={selectAccessory}
                        onAccessoryTransformStart={beginAccessoryEdit}
                        onAccessoryTransform={handleAccessoryTransform}
                        onAccessoryLoadError={handleAccessoryLoadError}
                        onCanvasReady={canvasReady}
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="studio3d-single-view" data-capture-view={activeView}>
                  <MascotCanvas
                    sourceScene={sourceScene}
                    design={design}
                    view={activeView}
                              cameraZoom={cameraZoom}
                    interactive
                    transformMode={transformMode}
                    activeAccessoryId={activeAccessoryId}
                    onAccessorySelect={selectAccessory}
                    onAccessoryTransformStart={beginAccessoryEdit}
                    onAccessoryTransform={handleAccessoryTransform}
                    onAccessoryLoadError={handleAccessoryLoadError}
                    onCanvasReady={canvasReady}
                  />
                </div>
              )
            )}
            {!modelLoading && !modelError && (
              <div className="studio3d-status-bar">
                <span><i /> WebGL · {modelAsset}</span>
                <span>{showFourViews ? '4 viewports đồng bộ' : `Góc nhìn ${selectedViewLabel.toLowerCase()}`}</span>
                <div className="studio3d-transform-tools">
                  {[
                    ['translate', 'Di chuyển', <Move size={14} />],
                    ['rotate', 'Xoay', <RotateCw size={14} />],
                    ['scale', 'Thay đổi kích thước', <Maximize2 size={14} />]
                  ].map(([mode, label, icon]) => (
                    <button
                      type="button"
                      key={mode}
                      aria-label={label}
                      aria-pressed={transformMode === mode}
                      onClick={() => setTransformMode(mode)}
                      className={transformMode === mode ? 'studio3d-tool-button studio3d-tool-button--active' : 'studio3d-tool-button'}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <aside className="studio3d-panel studio3d-inspector">
            <div className="studio3d-panel-title">
              <div><small>THÔNG SỐ</small><h2>Thiết kế của bạn</h2></div>
              <span className="studio3d-panel-sparkle">✿</span>
            </div>
            <label className="studio3d-field-label" htmlFor="studio3d-name">Tên mascot</label>
            <input
              id="studio3d-name"
              value={design.name}
              maxLength={32}
              onChange={event => updateDesign(previous => ({ ...previous, name: event.target.value }))}
              className="studio3d-name-input"
            />
            {savedDesigns.length > 0 && (
              <label className="studio3d-saved-picker">
                <span>Mở thiết kế đã lưu</span>
                <select value="" onChange={event => openSavedDesign(event.target.value)}>
                  <option value="">Chọn thiết kế 3D...</option>
                  {savedDesigns.map(item => (
                    <option key={item.id} value={item.id}>{item.name || 'Mascot 3D'} · {new Date(item.updatedAt || item.createdAt).toLocaleDateString('vi-VN')}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="studio3d-inspector-section">
              <div className="studio3d-inspector-label"><span>Nhân vật</span><b>{selectedCharacter.name}</b></div>
              <small>Blender · GLB 2.0</small>
            </div>
            <div className="studio3d-inspector-section">
              <div className="studio3d-inspector-label"><span>Góc nhìn</span><b>{selectedViewLabel}</b></div>
              <small>{showFourViews ? 'Trước · Sau · Trái · Phải' : 'Xoay bằng chuột hoặc thao tác cảm ứng'}</small>
            </div>

            {selectedAccessory && (
              <section className="studio3d-selected-item">
                <div className="studio3d-inspector-label">
                  <span>Sản phẩm đang chọn</span>
                  <button type="button" onClick={() => {
                    updateDesign(previous => ({ ...previous, items: previous.items.filter(item => item.design_item_id !== activeAccessoryId) }));
                    setActiveAccessoryId('');
                  }} aria-label="Xóa sản phẩm"><Trash2 size={15} /></button>
                </div>
                <b>{selectedAccessory.name}</b>
                <div className="studio3d-transform-hint">Kéo gizmo trực tiếp trên mô hình để điều chỉnh.</div>
                {selectedAccessory.available_colors?.length > 0 && (
                  <label className="studio3d-field-label" htmlFor="studio3d-accessory-color">Màu phụ kiện</label>
                )}
                {selectedAccessory.available_colors?.length > 0 && (
                  <select
                    id="studio3d-accessory-color"
                    value={selectedAccessory.selected_color}
                    onChange={event => {
                      const variant = selectedAccessory.available_colors.find(color => color.value === event.target.value);
                      updateAccessory(activeAccessoryId, {
                        selected_color: event.target.value,
                        variant_id: variant?.variant_id,
                        unit_price: variant?.price ?? selectedAccessory.unit_price
                      });
                    }}
                    className="studio3d-select"
                  >
                    {selectedAccessory.available_colors.map(color => <option key={color.value} value={color.value}>{color.name}</option>)}
                  </select>
                )}
                <button type="button" onClick={resetAccessoryTransform} className="studio3d-reset-item">
                  <RotateCcw size={13} /> Đặt lại vị trí mặc định
                </button>
              </section>
            )}

            <section className="studio3d-accessory-stack">
              <div className="studio3d-inspector-label">
                <span>Sản phẩm đang dùng</span><b>{design.items.length}</b>
              </div>
              {design.items.length
                ? design.items.map(item => (
                  <button
                    type="button"
                    key={item.design_item_id}
                    onClick={() => setActiveAccessoryId(item.design_item_id)}
                    className={item.design_item_id === activeAccessoryId ? 'studio3d-item-row studio3d-item-row--active' : 'studio3d-item-row'}
                  >
                    <span>✦</span><span>{item.name}</span><b>{money(item.unit_price)}</b>
                  </button>
                ))
                : <p>Chưa có sản phẩm. Chọn món yêu thích trong thư viện.</p>}
            </section>

            <section className="studio3d-price-card">
              <div><span>{selectedCharacter.name}</span><b>{money(selectedCharacter.price)}</b></div>
              <div><span>Sản phẩm ({design.items.length})</span><b>{money(accessoryTotal)}</b></div>
              <div className="studio3d-total"><span>Tổng cộng</span><b>{money(total)}</b></div>
            </section>

            <div className="studio3d-history-actions">
              <button type="button" onClick={undo} disabled={!historyRef.current.length} aria-label="Hoàn tác"><Undo2 size={15} />Hoàn tác</button>
              <button type="button" onClick={redo} disabled={!futureRef.current.length} aria-label="Làm lại"><Redo2 size={15} />Làm lại</button>
              <button type="button" onClick={reset} aria-label="Đặt lại thiết kế"><RotateCcw size={15} />Đặt lại</button>
            </div>
            <button type="button" onClick={save} disabled={busy || modelLoading || Boolean(modelError)} className="studio3d-save-button">
              <Save size={16} />{busy ? 'Đang lưu...' : saved ? 'Đã lưu thiết kế' : 'Lưu thiết kế'}
            </button>
            <button type="button" onClick={buy} className="studio3d-cart-button">
              <ShoppingBag size={16} />Thêm thiết kế vào giỏ
            </button>
            <p className="studio3d-local-note">Bản thử nghiệm 3D · Dữ liệu lưu trên thiết bị</p>
          </aside>
        </div>
        <div className="studio3d-model-footnote">
          <span>Model source: <a href={mascot3dModelUrl(modelAsset)} download={modelAsset}>{modelAsset}</a></span>
          <span>Điều khiển: kéo để xoay · cuộn hoặc chụm để zoom · chuột phải để pan</span>
        </div>
      </div>
    </main>
  );
}
