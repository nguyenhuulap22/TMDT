import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  Check,
  Redo2,
  RotateCcw,
  Save,
  ShoppingBag,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import MascotPreview from '../components/MascotPreview';
import { money } from '../components/common';
import { designService } from '../services/designService';
import { mascotSizeService } from '../services/mascotSizeService';
import { mascotTemplateService } from '../services/mascotTemplateService';
import { componentService } from '../services/componentService';
import { productService } from '../services/productService';
import {
  initialStudioDesign,
  studioComponentFromTemplateLink,
  studioDesignFromBackend,
  studioDesignPayload,
  studioProductFromBackend,
  shouldAutoSaveStudioDraft
} from '../services/mascotStudioAdapter';
import { authService } from '../services/authService';
import { useAuthStore } from '../stores/useAuthStore';
import { useShopStore } from '../stores/useShopStore';
import { readJSON, writeJSON } from '../utils/storage';
import SafeImage from '../components/SafeImage';
import { createImageAssetId, getImageUploadError } from '../services/imageUpload';

const draftKey = 'idolmate-studio-draft-v2';
const typeIcons = {
  body: '🐰',
  ears: '🐇',
  eyes: '👀',
  mouth: '😊',
  hair: '💇',
  outfit: '👗',
  color: '🎨',
  accessory: '🎀'
};
const typeLabels = {
  body: 'Thân mascot',
  ears: 'Tai',
  eyes: 'Mắt',
  mouth: 'Miệng',
  hair: 'Tóc',
  outfit: 'Trang phục',
  color: 'Màu sắc',
  accessory: 'Phụ kiện'
};

const newDesignItemId = () => globalThis.crypto?.randomUUID?.()
  || `di-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

async function toEmbeddedImageDataUrl(href) {
  if (!href || href.startsWith('data:')) return href;
  let source;
  try {
    source = new URL(href, window.location.href).href;
  } catch {
    throw new Error('Một ảnh Component hoặc phụ kiện có URL không hợp lệ.');
  }
  const response = await fetch(source, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`Không thể tải ảnh để xuất PNG (HTTP ${response.status}).`);
  }
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) {
    throw new Error('Một asset không phải là ảnh hợp lệ.');
  }
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu ảnh để xuất PNG.'));
    reader.readAsDataURL(blob);
  });
}

async function renderPreviewPng(svg, width, height, multiplier = 2) {
  if (!svg || !Number.isFinite(width) || width <= 0
    || !Number.isFinite(height) || height <= 0) {
    throw new Error('Bản xem trước chưa có kích thước hợp lệ.');
  }

  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(Math.round(width * multiplier)));
  clone.setAttribute('height', String(Math.round(height * multiplier)));
  clone.style.transform = 'none';
  clone.querySelectorAll('image').forEach(image => {
    image.setAttribute('crossorigin', 'anonymous');
  });
  clone.querySelectorAll('[data-selection-overlay]').forEach(overlay => overlay.remove());

  const imageElements = [...clone.querySelectorAll('image')];
  for (const image of imageElements) {
    const href = image.getAttribute('href') || image.getAttribute('xlink:href');
    if (!href) continue;
    const embedded = await toEmbeddedImageDataUrl(href);
    image.setAttribute('href', embedded);
    image.removeAttribute('xlink:href');
  }
  const svgBlob = new Blob(
    [new XMLSerializer().serializeToString(clone)],
    { type: 'image/svg+xml;charset=utf-8' }
  );
  const source = URL.createObjectURL(svgBlob);

  return await new Promise((resolve, reject) => {
    const image = new Image();
    const timeout = window.setTimeout(() => {
      URL.revokeObjectURL(source);
      reject(new Error('Xuất PNG quá thời gian. Kiểm tra lại các asset ảnh.'));
    }, 15000);
    image.onload = () => {
      window.clearTimeout(timeout);
      URL.revokeObjectURL(source);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * multiplier);
      canvas.height = Math.round(height * multiplier);
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Không thể tạo ảnh PNG trong trình duyệt.'));
        return;
      }

      try {
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
          if (!blob) {
            reject(new Error('Không thể xuất bản xem trước thành PNG.'));
            return;
          }
          resolve(blob);
        }, 'image/png');
      } catch {
        reject(new Error('Không thể xuất PNG. Kiểm tra quyền truy cập CORS của các ảnh Component.'));
      }
    };
    image.onerror = () => {
      window.clearTimeout(timeout);
      URL.revokeObjectURL(source);
      reject(new Error('Không thể dựng ảnh PNG từ các asset của thiết kế.'));
    };
    image.src = source;
  });
}

function categoryTabs(products) {
  const categories = new Map();
  products.forEach(product => {
    if (!product.category_id || categories.has(product.category_id)) return;
    const rawName = product.category_name || '';
    const localizedName = /^outfits$/i.test(rawName) ? 'Trang phục'
      : /^accessories$/i.test(rawName) ? 'Phụ kiện'
        : rawName;
    categories.set(product.category_id, {
      id: product.category_id,
      name: localizedName,
      icon: '🎀'
    });
  });
  return [...categories.values()];
}

function templateComponentTypes(template) {
  const types = new Map();
  (template?.components || []).forEach(link => {
    const type = link.component.componentType.toLowerCase();
    if (!types.has(type)) {
      types.set(type, {
        id: type,
        label: typeLabels[type] || link.component.componentType,
        icon: typeIcons[type] || '✨'
      });
    }
  });
  return [...types.values()];
}

function isCompatibleDraft(draft, template, size, catalog) {
  if (!draft || draft.id || draft.templateId !== template?.id || draft.sizeId !== size?.id
    || !Array.isArray(draft.components) || !Array.isArray(draft.items)) {
    return false;
  }
  const componentIds = new Set((template.components || []).map(link => link.componentId));
  const variantIds = new Set(catalog.flatMap(product => (
    product.available_colors.map(variant => variant.id)
  )));
  return draft.components.every(component => (
    componentIds.has(component.componentId)
    && ['positionX', 'positionY', 'scale', 'rotation'].every(field => Number.isFinite(Number(component[field])))
  )) && draft.items.every(item => (
    variantIds.has(item.variant_id)
    && ['position_x', 'position_y', 'scale', 'rotation'].every(field => Number.isFinite(Number(item[field])))
  ));
}

function selectedComponentFor(design, componentId) {
  return design.components.find(component => component.componentId === componentId);
}

export default function Studio() {
  const [params, setParams] = useSearchParams();
  const queryKey = params.toString();
  const navigate = useNavigate();
  const addDesign = useShopStore(state => state.addDesign);
  const notify = useShopStore(state => state.notify);
  const previewRef = React.useRef(null);
  const saveLockRef = React.useRef(false);
  const previewUploadRef = React.useRef({ signature: '', assetId: '' });
  const previewRecoveryRef = React.useRef('');
  const dragRef = React.useRef(null);
  const historyRef = React.useRef([]);
  const redoRef = React.useRef([]);
  const processedAccessoryRef = React.useRef('');
  const draftTimeoutRef = React.useRef(null);
  const [templates, setTemplates] = React.useState([]);
  const [components, setComponents] = React.useState([]);
  const [sizes, setSizes] = React.useState([]);
  const [catalog, setCatalog] = React.useState([]);
  const [catalogReady, setCatalogReady] = React.useState(false);
  const [designReady, setDesignReady] = React.useState(false);
  const [hasDraftConflict, setHasDraftConflict] = React.useState(false);
  const [catalogError, setCatalogError] = React.useState('');
  const [designError, setDesignError] = React.useState('');
  const [design, setDesign] = React.useState(() => initialStudioDesign(null, null));
  const [tab, setTab] = React.useState('body');
  const [zoom, setZoom] = React.useState(1);
  const [selectedAccessoryId, setSelectedAccessoryId] = React.useState('');
  const [selectedComponentId, setSelectedComponentId] = React.useState('');
  const [assetStatus, setAssetStatus] = React.useState({ ready: false, errors: false });
  const [saved, setSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const onAssetStatus = React.useCallback(status => setAssetStatus(status), []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      mascotTemplateService.list({ page: 1, limit: 100 }),
      componentService.list({ page: 1, limit: 100 }),
      mascotSizeService.list({ page: 1, limit: 100 }),
      productService.listBackend({ customizable: 'true', page: 1, limit: 50 })
    ]).then(([templateResult, componentResult, sizeResult, productResult]) => {
      if (!active) return;
      setTemplates(templateResult.data.templates || []);
      setComponents(componentResult.data.components || []);
      setSizes(sizeResult.data.sizes || []);
      setCatalog((productResult.data.products || [])
        .filter(product => product.isCustomizable)
        .map(studioProductFromBackend));
    }).catch(error => {
      if (active) setCatalogError(error.message || 'Không thể tải dữ liệu Mascot Studio từ Backend.');
    }).finally(() => {
      if (active) setCatalogReady(true);
    });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    if (!catalogReady) return undefined;
    let active = true;
    const designId = new URLSearchParams(queryKey).get('id');
    setDesignReady(false);
    setDesignError('');

    if (designId) {
      setHasDraftConflict(true);
      if (!authService.hasBackendSession()) {
        setDesignError('Vui lòng đăng nhập bằng tài khoản Backend để tải thiết kế này.');
        setDesignReady(true);
        return undefined;
      }

      designService.getBackend(designId).then(response => {
        if (!active) return;
        const backendDesign = response.data.design;
        const template = templates.find(item => item.id === backendDesign.templateId) || null;
        setDesign({
          ...studioDesignFromBackend(backendDesign, template, catalog),
          studioTemplate: template
        });
        setHasDraftConflict(false);
        if (!template) {
          setDesignError('Mẫu mascot không còn công khai; đang hiển thị ảnh preview đã lưu ở chế độ chỉ xem.');
        }
        setSaved(Boolean(backendDesign.previewImageUrl));
      }).catch(error => {
        if (active) setDesignError(error.message || 'Không thể tải thiết kế từ Backend.');
      }).finally(() => {
        if (active) setDesignReady(true);
      });
      return () => { active = false; };
    }

    const draft = readJSON(draftKey, null);
    const draftTemplate = templates.find(item => item.id === draft?.templateId);
    const draftSize = sizes.find(item => item.id === draft?.sizeId);
    if (isCompatibleDraft(draft, draftTemplate, draftSize, catalog)) {
      setHasDraftConflict(false);
      setDesign({ ...draft, studioTemplate: draftTemplate });
      setSaved(false);
    } else {
      setHasDraftConflict(Boolean(draft));
      if (draft) {
        setDesignError('Bản nháp cũ không tương thích; Studio giữ nguyên bản nháp đó cho đến khi bạn chỉnh sửa hoặc chọn mẫu cho thiết kế mới.');
      }
      const template = templates[0] || null;
      const size = sizes[0] || null;
      setDesign({
        ...initialStudioDesign(template, size),
        studioTemplate: template
      });
      setSaved(false);
    }
    const firstType = templateComponentTypes(templates[0])[0]?.id;
    if (firstType) setTab(firstType);
    setDesignReady(true);
    return () => { active = false; };
  }, [catalog, catalogReady, queryKey, sizes, templates]);

  const template = design.studioTemplate
    || templates.find(item => item.id === design.templateId)
    || null;
  const componentTabs = templateComponentTypes(template);
  const accessoryTabs = categoryTabs(catalog);
  const studioTabs = [...componentTabs, ...accessoryTabs];
  const componentById = new Map(components.map(component => [component.id, component]));
  const linkedComponentIds = new Set(templates.flatMap(item =>
    (item.components || []).map(link => String(link.componentId))
  ));
  const unlinkedActiveComponents = components.filter(component =>
    component.status === 'ACTIVE' && !linkedComponentIds.has(String(component.id))
  );
  const visibleComponents = (template?.components || [])
    .filter(link => link.component.componentType.toLowerCase() === tab)
    .map(link => ({
      ...link,
      component: { ...link.component, ...(componentById.get(link.componentId) || {}) }
    }));
  const visibleProducts = catalog.filter(product => (
    product.category_id === tab && product.customizable && product.available_colors.length > 0
  ));
  const size = sizes.find(item => item.id === design.sizeId);
  const selectedAccessory = design.items.find(item => item.design_item_id === selectedAccessoryId);
  const selectedProduct = selectedAccessory
    ? catalog.find(product => product.id === selectedAccessory.product_id)
    : null;
  const selectedComponent = selectedComponentFor(design, selectedComponentId);
  const previewOnly = Boolean(design.id && !template);
  const total = saved && design.totalPrice !== null ? Number(design.totalPrice) : null;
  const estimatedTotal = size
    ? Number(size.basePrice)
      + design.components.reduce((sum, component) => sum + Number(component.additionalPrice || 0), 0)
      + design.items.reduce((sum, item) => (
        sum + Number(item.unit_price || 0) * Number(item.quantity || 1)
      ), 0)
    : null;
  const combinedLayers = [
    ...design.components.map(component => ({
      id: component.componentId,
      kind: 'component',
      name: component.componentName,
      order: component.layerOrder
    })),
    ...design.items.map(item => ({
      id: item.design_item_id,
      kind: 'accessory',
      name: item.name,
      order: item.layer_order
    }))
  ].sort((left, right) => left.order - right.order);
  const currentLabel = studioTabs.find(item => item.id === tab)?.label
    || studioTabs.find(item => item.id === tab)?.name
    || 'Phụ kiện';

  React.useEffect(() => {
    if (!shouldAutoSaveStudioDraft({ design, designReady, hasDraftConflict })) return undefined;
    window.clearTimeout(draftTimeoutRef.current);
    draftTimeoutRef.current = window.setTimeout(() => {
      if (!shouldAutoSaveStudioDraft({ design, designReady, hasDraftConflict })) return;
      if (!writeJSON(draftKey, design)) notify('Không thể tự lưu bản nháp trên thiết bị.');
    }, 250);
    return () => window.clearTimeout(draftTimeoutRef.current);
  }, [design, designReady, hasDraftConflict, notify]);

  React.useEffect(() => {
    if (!designReady || !design.id || design.previewImageUrl || previewOnly
      || !template || !assetStatus.ready || !authService.hasBackendSession()) return undefined;
    const signature = JSON.stringify({
      id: design.id,
      components: design.components,
      items: design.items
    });
    if (previewRecoveryRef.current === signature) return undefined;
    previewRecoveryRef.current = signature;
    let active = true;
    const recover = async () => {
      try {
        await new Promise(resolve => window.requestAnimationFrame(resolve));
        const previewBlob = await renderPreviewPng(
          previewRef.current,
          Number(template.canvasWidth),
          Number(template.canvasHeight)
        );
        if (!active) return;
        const response = await designService.uploadPreview(
          design.id,
          previewBlob,
          createImageAssetId()
        );
        if (!active) return;
        setDesign(previous => ({
          ...previous,
          previewImageUrl: response.data.design.previewImageUrl,
          totalPrice: response.data.design.totalPrice
        }));
        setSaved(true);
        notify('Đã khôi phục và lưu lại ảnh Preview từ dữ liệu thiết kế.');
      } catch (recoveryError) {
        previewRecoveryRef.current = '';
        if (active) notify(`Không thể khôi phục ảnh Preview: ${recoveryError.message}`);
      }
    };
    recover();
    return () => { active = false; };
  }, [assetStatus.ready, catalog, design, designReady, hasDraftConflict, notify, previewOnly, template]);

  React.useEffect(() => {
    if (!design.previewImageUrl) return undefined;
    let active = true;
    const probe = new Image();
    probe.onload = () => undefined;
    probe.onerror = () => {
      if (active) {
        setDesign(previous => previous.previewImageUrl
          ? { ...previous, previewImageUrl: null }
          : previous);
      }
    };
    probe.src = design.previewImageUrl;
    return () => { active = false; };
  }, [design.previewImageUrl]);

  React.useEffect(() => {
    if (studioTabs.some(item => item.id === tab)) return;
    setTab(studioTabs[0]?.id || '');
  }, [studioTabs, tab]);

  const updateDesign = (updater, record = true) => {
    if (record && designReady) {
      historyRef.current = [...historyRef.current.slice(-19), design];
      redoRef.current = [];
    }
    setDesign(previous => typeof updater === 'function' ? updater(previous) : updater);
    setSaved(false);
    if (hasDraftConflict) {
      setHasDraftConflict(false);
      setDesignError('');
    }
  };

  const updateAccessory = (itemId, changes, record = true) => {
    updateDesign(previous => ({
      ...previous,
      items: previous.items.map(item => (
        item.design_item_id === itemId ? { ...item, ...changes } : item
      ))
    }), record);
  };

  const updateComponent = (componentId, changes, record = true) => {
    updateDesign(previous => ({
      ...previous,
      components: previous.components.map(component => (
        component.componentId === componentId ? { ...component, ...changes } : component
      ))
    }), record);
  };

  const selectComponent = link => {
    const nextComponent = studioComponentFromTemplateLink(link);
    updateDesign(previous => {
      const type = nextComponent.componentType;
      const existing = previous.components.find(component => component.componentType === type);
      return {
        ...previous,
        components: [
          ...previous.components.filter(component => component.componentType !== type),
          {
            ...nextComponent,
            positionX: existing?.positionX ?? nextComponent.positionX,
            positionY: existing?.positionY ?? nextComponent.positionY,
            scale: existing?.scale ?? nextComponent.scale,
            rotation: existing?.rotation ?? nextComponent.rotation,
            layerOrder: existing?.layerOrder ?? nextComponent.layerOrder
          }
        ].sort((left, right) => left.layerOrder - right.layerOrder),
        previewImageUrl: null,
        totalPrice: null
      };
    });
    setSelectedComponentId(link.componentId);
    setSelectedAccessoryId('');
  };

  const chooseTemplate = templateId => {
    const nextTemplate = templates.find(item => item.id === templateId);
    if (!nextTemplate) return;
    const nextDesign = initialStudioDesign(nextTemplate, size || sizes[0]);
    updateDesign(previous => ({
      ...nextDesign,
      id: previous.id,
      name: previous.name,
      items: previous.items,
      studioTemplate: nextTemplate,
      previewImageUrl: null,
      totalPrice: null
    }));
    setSelectedComponentId('');
    setTab(templateComponentTypes(nextTemplate)[0]?.id || '');
  };

  const addAccessory = product => {
    if (!product.customizable || !product.available_colors.length) {
      notify('Sản phẩm này chưa có biến thể khả dụng cho Mascot Studio.');
      return;
    }
    const variant = product.available_colors[0];
    const imageUrl = variant.imageUrl || product.image_url;
    if (!imageUrl) {
      notify('Phụ kiện chưa có ảnh hợp lệ nên không thể thêm vào preview.');
      return;
    }
    const nextItem = {
      design_item_id: newDesignItemId(),
      product_id: product.id,
      variant_id: variant.id,
      name: product.name,
      category_id: product.category_id,
      position_x: Number(product.mascotAccessory?.defaultPositionX ?? Number(template?.canvasWidth || 250) / 2),
      position_y: Number(product.mascotAccessory?.defaultPositionY ?? Number(template?.canvasHeight || 300) / 2),
      scale: Number(product.mascotAccessory?.defaultScale ?? 0.5),
      rotation: Number(product.mascotAccessory?.defaultRotation ?? 0),
      layer_order: Math.max(
        Number(product.mascotAccessory?.defaultLayerOrder ?? 0),
        Math.max(0, ...design.items.map(item => item.layer_order || 0)) + 10
      ),
      selected_color: variant.colorHex || '',
      quantity: 1,
      unit_price: variant.price,
      image_url: imageUrl,
      available_colors: product.available_colors
    };
    updateDesign(previous => ({ ...previous, items: [...previous.items, nextItem] }));
    setSelectedAccessoryId(nextItem.design_item_id);
    setSelectedComponentId('');
    notify(`Đã thêm ${product.name}`);
  };

  const clientToCanvasPoint = (svg, event) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = svg.getScreenCTM();
    return matrix ? point.matrixTransform(matrix.inverse()) : { x: event.clientX, y: event.clientY };
  };

  const pointerDown = (layer, kind, event, transformMode = 'move', centerX, centerY) => {
    event.preventDefault();
    event.stopPropagation();
    const svg = previewRef.current;
    if (!svg || !template) return;
    const component = kind === 'component';
    const canvasWidth = Number(template.canvasWidth);
    const canvasHeight = Number(template.canvasHeight);
    const originX = Number(component ? layer.positionX : layer.position_x);
    const originY = Number(component ? layer.positionY : layer.position_y);
    if (!Number.isFinite(originX) || !Number.isFinite(originY)) return;
    const pointer = clientToCanvasPoint(svg, event);
    const center = transformMode === 'move'
      ? { x: originX, y: originY }
      : { x: Number(centerX), y: Number(centerY) };
    const startDistance = Math.hypot(pointer.x - center.x, pointer.y - center.y);
    const startAngle = Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180 / Math.PI;
    dragRef.current = {
      pointerId: event.pointerId,
      id: component ? layer.componentId : layer.design_item_id,
      kind,
      mode: transformMode,
      startPointer: pointer,
      startDistance,
      startAngle,
      center,
      originScale: Number(layer.scale),
      originRotation: Number(layer.rotation),
      originX,
      originY,
      canvasWidth,
      canvasHeight
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      try {
        svg.setPointerCapture?.(event.pointerId);
      } catch {
        // Pointer capture is optional outside browser pointer implementations.
      }
    }
    if (component) {
      setSelectedComponentId(layer.componentId);
      setSelectedAccessoryId('');
    } else {
      setSelectedAccessoryId(layer.design_item_id);
      setSelectedComponentId('');
    }
    historyRef.current = [...historyRef.current.slice(-19), design];
    redoRef.current = [];
  };

  const pointerMove = event => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !template) return;
    const svg = previewRef.current;
    const pointer = clientToCanvasPoint(svg, event);
    const isComponent = drag.kind === 'component';
    if (drag.mode === 'resize') {
      const distance = Math.hypot(pointer.x - drag.center.x, pointer.y - drag.center.y);
      if (drag.startDistance > 0) {
        const scale = Math.max(0.08, Math.min(5, drag.originScale * distance / drag.startDistance));
        if (isComponent) updateComponent(drag.id, { scale }, false);
        else updateAccessory(drag.id, { scale }, false);
      }
      return;
    }
    if (drag.mode === 'rotate') {
      const angle = Math.atan2(pointer.y - drag.center.y, pointer.x - drag.center.x) * 180 / Math.PI;
      let rotation = drag.originRotation + angle - drag.startAngle;
      rotation = ((rotation + 180) % 360 + 360) % 360 - 180;
      if (isComponent) updateComponent(drag.id, { rotation }, false);
      else updateAccessory(drag.id, { rotation }, false);
      return;
    }
    const nextX = drag.originX + pointer.x - drag.startPointer.x;
    const nextY = drag.originY + pointer.y - drag.startPointer.y;
    const changes = {
      [isComponent ? 'positionX' : 'position_x']: Math.max(-drag.canvasWidth, Math.min(drag.canvasWidth * 2, nextX)),
      [isComponent ? 'positionY' : 'position_y']: Math.max(-drag.canvasHeight, Math.min(drag.canvasHeight * 2, nextY))
    };
    if (isComponent) updateComponent(drag.id, changes, false);
    else updateAccessory(drag.id, changes, false);
  };

  const pointerUp = event => {
    if (dragRef.current?.pointerId === event.pointerId) {
      try {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      } catch {
        // Capture may already be released by the browser.
      }
      dragRef.current = null;
    }
  };

  const moveLayer = (kind, id, direction) => {
    const layers = [
      ...design.components.map(component => ({
        kind: 'component',
        id: component.componentId,
        order: component.layerOrder
      })),
      ...design.items.map(item => ({
        kind: 'accessory',
        id: item.design_item_id,
        order: item.layer_order
      }))
    ].sort((left, right) => left.order - right.order);
    const index = layers.findIndex(layer => layer.kind === kind && layer.id === id);
    const target = Math.max(0, Math.min(layers.length - 1, index + direction));
    if (index < 0 || target === index) return;
    [layers[index], layers[target]] = [layers[target], layers[index]];
    const nextOrder = new Map(layers.map((layer, layerIndex) => [
      `${layer.kind}:${layer.id}`,
      (layerIndex + 1) * 10
    ]));
    updateDesign(previous => ({
      ...previous,
      components: previous.components.map(component => ({
        ...component,
        layerOrder: nextOrder.get(`component:${component.componentId}`)
      })),
      items: previous.items.map(item => ({
        ...item,
        layer_order: nextOrder.get(`accessory:${item.design_item_id}`)
      }))
    }));
  };

  const removeSelectedLayer = () => {
    if (selectedAccessoryId) {
      updateDesign(previous => ({
        ...previous,
        items: previous.items.filter(item => item.design_item_id !== selectedAccessoryId)
      }));
      setSelectedAccessoryId('');
      notify('Đã tháo phụ kiện khỏi thiết kế.');
      return;
    }
    if (!selectedComponentId) return;
    const component = design.components.find(item => item.componentId === selectedComponentId);
    if (!component || component.isRequired) return;
    updateDesign(previous => ({
      ...previous,
      components: previous.components.filter(item => item.componentId !== selectedComponentId)
    }));
    setSelectedComponentId('');
    notify('Đã tháo Component khỏi thiết kế.');
  };

  const undo = () => {
    const previous = historyRef.current.pop();
    if (previous) {
      redoRef.current.push(design);
      setDesign(previous);
      setSaved(false);
    }
  };

  const redo = () => {
    const next = redoRef.current.pop();
    if (next) {
      historyRef.current.push(design);
      setDesign(next);
      setSaved(false);
    }
  };

  React.useEffect(() => {
    const onKeyDown = event => {
      const target = event.target;
      const editingText = target instanceof HTMLElement
        && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (event.key === 'Delete' && !editingText) {
        event.preventDefault();
        removeSelectedLayer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAccessoryId, selectedComponentId, design, notify]);

  const save = async () => {
    if (saveLockRef.current) return;
    const authUser = useAuthStore.getState().user;
    if (!authUser || !authService.hasBackendSession()) {
      notify('Vui lòng đăng nhập bằng tài khoản Backend để lưu thiết kế.');
      navigate('/login', { state: { from: '/studio' } });
      return;
    }
    if (!template || !design.templateId || !design.sizeId || !design.components.length) {
      notify('Chọn mẫu mascot, kích thước và ít nhất một Component trước khi lưu.');
      return;
    }
    if (!assetStatus.ready) {
      notify(assetStatus.errors
        ? 'Một hoặc nhiều ảnh Component/Phụ kiện không hợp lệ hoặc không truy cập được.'
        : 'Đang tải kích thước ảnh thực tế. Vui lòng đợi rồi lưu lại.');
      return;
    }
    if (!design.name.trim()) {
      notify('Hãy đặt tên cho mascot của bạn.');
      return;
    }

    saveLockRef.current = true;
    setSaving(true);
    try {
      const previewBlob = await renderPreviewPng(
        previewRef.current,
        Number(template.canvasWidth),
        Number(template.canvasHeight)
      );
      const payload = studioDesignPayload(design);
      const signature = JSON.stringify(payload);
      if (previewUploadRef.current.signature !== signature) {
        previewUploadRef.current = {
          signature,
          assetId: createImageAssetId()
        };
      }
      const response = design.id
        ? await designService.updateBackend(design.id, payload)
        : await designService.createBackend(payload);
      let backendDesign = response.data.design;

      try {
        const previewError = getImageUploadError(previewBlob);
        if (previewError) throw new Error(previewError);
        const previewResponse = await designService.uploadPreview(
          backendDesign.id,
          previewBlob,
          previewUploadRef.current.assetId
        );
        backendDesign = previewResponse.data.design;
        previewUploadRef.current = { signature: '', assetId: '' };
      } catch (previewError) {
        const mapped = studioDesignFromBackend(backendDesign, template, catalog);
        setDesign({ ...mapped, studioTemplate: template });
        setSaved(false);
        const nextParams = new URLSearchParams(params);
        nextParams.set('id', backendDesign.id);
        setParams(nextParams, { replace: true });
        notify(`Thiết kế đã lưu nhưng ảnh preview chưa được tải lên: ${previewError.message}`);
        return;
      }

      const mapped = studioDesignFromBackend(backendDesign, template, catalog);
      setDesign({ ...mapped, studioTemplate: template });
      setSaved(true);
      setSelectedAccessoryId('');
      setSelectedComponentId('');
      const nextParams = new URLSearchParams(params);
      nextParams.set('id', backendDesign.id);
      setParams(nextParams, { replace: true });
      notify('Thiết kế và ảnh preview đã được lưu vào Backend.');
    } catch (saveError) {
      notify(saveError.message || 'Không thể lưu thiết kế.');
    } finally {
      saveLockRef.current = false;
      setSaving(false);
    }
  };

  const downloadPng = async () => {
    if (!template || !assetStatus.ready) {
      notify('Ảnh Component/Phụ kiện chưa tải xong hoặc không hợp lệ.');
      return;
    }
    try {
      const blob = await renderPreviewPng(
        previewRef.current,
        Number(template.canvasWidth),
        Number(template.canvasHeight)
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `idolmate-${design.name.replace(/\s+/g, '-')}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify('Ảnh PNG đã tải xuống.');
    } catch (error) {
      notify(error.message || 'Không thể xuất PNG.');
    }
  };

  const reset = () => {
    if (!template) return;
    const initial = initialStudioDesign(template, size || sizes[0]);
    updateDesign(previous => ({
      ...initial,
      id: previous.id,
      name: initial.name,
      studioTemplate: template
    }));
    setSelectedAccessoryId('');
    setSelectedComponentId('');
  };

  const buy = async checkoutNow => {
    const user = useAuthStore.getState().user;
    if (!user || !authService.hasBackendSession()) {
      navigate('/login', {
        state: { from: checkoutNow ? '/checkout' : '/studio' }
      });
      return;
    }
    if (user.role !== 'customer') {
      notify('Chỉ tài khoản khách hàng mới có thể mua thiết kế Mascot.');
      return;
    }
    if (!design.id || !saved || !design.previewImageUrl || total === null) {
      notify('Lưu thiết kế trước để Backend tính giá và xác nhận dữ liệu.');
      return;
    }
    const added = await addDesign(design.id, design.name);
    if (added) navigate(checkoutNow ? '/checkout' : '/cart');
  };

  const updateTemplateSize = sizeId => {
    const selected = sizes.find(item => item.id === sizeId);
    if (!selected) return;
    updateDesign(previous => ({
      ...previous,
      sizeId: selected.id,
      sizeCm: selected.sizeCm,
      totalPrice: null,
      previewImageUrl: null
    }));
  };

  const incomingAccessory = params.get('accessory')
    || params.get('product_id')
    || params.get('component_id');
  React.useEffect(() => {
    if (!designReady || !incomingAccessory || processedAccessoryRef.current === incomingAccessory) return;
    const product = catalog.find(item => (
      item.id === incomingAccessory || item.product_id === incomingAccessory
    ));
    if (product) addAccessory(product);
    else notify('Không tìm thấy phụ kiện hoặc sản phẩm không khả dụng cho Mascot Studio.');
    processedAccessoryRef.current = incomingAccessory;
    const nextParams = new URLSearchParams(params);
    ['accessory', 'product_id', 'component_id'].forEach(key => nextParams.delete(key));
    setParams(nextParams, { replace: true });
  }, [catalog, designReady, incomingAccessory, notify, params, setParams]);

  const displayPrice = total !== null
    ? money(total)
    : estimatedTotal !== null
      ? money(estimatedTotal)
      : 'Chọn size';

  return (
    <main className="studio-designer-page container py-5">
      <div className="studio-page-head flex items-center justify-between mb-3">
        <div>
          <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">Make it yours</p>
          <h1 className="heading text-3xl md:text-4xl font-bold mt-1">Mascot Studio</h1>
        </div>
        <button onClick={() => navigate('/designs')} className="text-sm underline">Thiết kế đã lưu</button>
      </div>

      {!designReady && <p className="py-6 text-center">Đang tải Mascot Studio từ Backend...</p>}
      {catalogError && <p role="alert" className="mb-4 text-sm text-[#d96c75]">{catalogError}</p>}
      {designError && <p role="alert" className="mb-4 text-sm text-[#d96c75]">{designError}</p>}
      {unlinkedActiveComponents.length > 0 && (
        <p role="status" className="mb-4 rounded-xl border border-[#ead9e3] bg-white px-4 py-3 text-xs text-[#756879]">
          Có {unlinkedActiveComponents.length} Component đang hoạt động chưa được liên kết với Template công khai:{' '}
          {unlinkedActiveComponents.map(component => component.componentName).join(', ')}.
          {' '}Liên kết Component trong trang Mascot Templates để sử dụng trong Studio.
        </p>
      )}

      <div className="studio-toolbars">
        <div className="studio-template-toolbar">
          <label>
            <span>Mẫu mascot</span>
            <select
              value={design.templateId || ''}
              onChange={event => chooseTemplate(event.target.value)}
              disabled={!templates.length || previewOnly}
            >
              {!templates.length && <option value="">Chưa có mẫu hoạt động</option>}
              {templates.map(item => <option key={item.id} value={item.id}>{item.templateName}</option>)}
            </select>
          </label>
          <label>
            <span>Tên mascot</span>
            <input
              value={design.name}
              onChange={event => updateDesign(previous => ({ ...previous, name: event.target.value, totalPrice: null }), false)}
              maxLength="28"
            />
          </label>
        </div>
      </div>

      <div className="studio-designer-grid">
        <section className="studio-library-column">
          <nav aria-label="Danh mục mascot" className="studio-category-sidebar bg-white rounded-[22px] p-3">
            {studioTabs.map(item => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-3 p-3 rounded-xl text-sm whitespace-nowrap ${tab === item.id
                  ? 'bg-[#f5e8ef] font-bold text-[#a76287]'
                  : 'hover:bg-[#faf7f9]'}`}
              >
                <span className="text-xl">{item.icon}</span>
                <span className="hidden lg:inline">{item.label || item.name}</span>
              </button>
            ))}
            {!studioTabs.length && (
              <p className="p-3 text-xs text-[#897e8f]">Chưa có Component hoặc phụ kiện hoạt động trong Backend.</p>
            )}
          </nav>

          <section className="studio-library-panel bg-white rounded-[22px] p-3">
            <div className="flex justify-between items-center gap-2">
              <h2 className="heading font-bold text-base truncate">{currentLabel}</h2>
              <span className="text-[10px] text-[#8e8291] whitespace-nowrap">
                {visibleProducts.length + visibleComponents.length} lựa chọn
              </span>
            </div>
            <div className="studio-library-grid grid grid-cols-2 gap-2 mt-3">
              {visibleComponents.map(link => {
                const component = link.component;
                const selected = design.components.some(item => item.componentId === link.componentId);
                return (
                  <button
                    key={link.id}
                    onClick={() => selectComponent(link)}
                    disabled={previewOnly}
                    className={`relative text-left border rounded-xl p-2.5 hover:border-[#dfa4c4] ${selected ? 'border-[#d89aba] bg-[#fbf4f8]' : ''}`}
                  >
                    <img
                      src={component.thumbnailUrl || component.imageUrl}
                      alt={component.componentName}
                      className="w-full aspect-square rounded-lg object-contain bg-[#faf3f7]"
                    />
                    <div className="text-[11px] font-semibold mt-1 leading-4">{component.componentName}</div>
                    <div className="text-[10px] text-[#8c808d]">
                      {Number(component.additionalPrice) ? `+ ${money(Number(component.additionalPrice))}` : 'Miễn phí'}
                    </div>
                    {selected && <Check size={14} className="absolute right-2 top-2 text-[#b76f93]" />}
                  </button>
                );
              })}

              {visibleProducts.map(product => (
                <article key={product.id} className="border rounded-xl p-2.5">
                  <img
                    src={product.image_url}
                    alt={product.name}
                    className="w-full aspect-square rounded-lg object-contain bg-[#faf3f7]"
                  />
                  <h3 className="text-[11px] font-semibold mt-2 leading-4">{product.name}</h3>
                  <p className="text-[10px] text-[#8c808d] mt-1">{money(product.price)}</p>
                  <button onClick={() => addAccessory(product)} className="w-full rounded-lg bg-[#f7eaf1] text-[#8d5272] text-[10px] font-semibold py-2 mt-2">
                    Thêm vào thiết kế
                  </button>
                </article>
              ))}
              {!visibleComponents.length && !visibleProducts.length && (
                <p className="col-span-2 py-8 text-center text-xs text-[#897e8f]">
                  Chưa có lựa chọn trong danh mục này.
                </p>
              )}
            </div>
          </section>
        </section>

        <section className="studio-board relative rounded-[22px] min-h-[510px] md:min-h-[680px] flex flex-col items-center justify-center overflow-hidden">
          <div className="absolute top-4 left-4 bg-white/90 px-3 py-2 rounded-xl text-xs z-10">
            Preview trực tiếp <span className="text-[#78b89a] ml-1">●</span>
          </div>
          <div className="absolute top-4 right-4 flex bg-white rounded-xl p-1 gap-1 z-10">
            <button aria-label="Thu nhỏ" onClick={() => setZoom(value => Math.max(.65, value - .1))} className="p-2">
              <ZoomOut size={16} />
            </button>
            <button aria-label="Phóng to" onClick={() => setZoom(value => Math.min(1.35, value + .1))} className="p-2">
              <ZoomIn size={16} />
            </button>
            <button aria-label="Khôi phục tỷ lệ mặc định" title="Khôi phục tỷ lệ mặc định" onClick={() => setZoom(1)} className="p-2">
              <RotateCcw size={16} />
            </button>
          </div>
          <div
            className="relative w-[72%] max-w-[390px] h-[390px] md:h-[500px] flex items-center justify-center transition-transform"
            onWheel={event => {
              if (!event.ctrlKey && !event.metaKey) return;
              event.preventDefault();
              setZoom(value => Math.max(.65, Math.min(1.35, value + (event.deltaY < 0 ? .1 : -.1))));
            }}
          >
            {template ? (
              <>
                {saved && design.previewImageUrl && !assetStatus.ready && (
                  <SafeImage
                    src={design.previewImageUrl}
                    alt={`Preview ${design.name}`}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                )}
                <MascotPreview
                  design={design}
                  zoom={zoom}
                  svgRef={previewRef}
                  selectedAccessoryId={selectedAccessoryId}
                  selectedComponentId={selectedComponentId}
                  onAssetStatus={onAssetStatus}
                  onComponentSelect={id => {
                    setSelectedComponentId(id);
                    setSelectedAccessoryId('');
                  }}
                  onAccessorySelect={id => {
                    setSelectedAccessoryId(id);
                    setSelectedComponentId('');
                  }}
                  onComponentPointerDown={(component, event) => pointerDown(component, 'component', event)}
                  onAccessoryPointerDown={(item, event) => pointerDown(item, 'accessory', event)}
                  onPointerMove={pointerMove}
                  onPointerUp={pointerUp}
                  onPointerCancel={pointerUp}
                  onTransformPointerDown={(layer, kind, event, mode, centerX, centerY) =>
                    pointerDown(layer, kind, event, mode, centerX, centerY)}
                  onSurfacePointerDown={() => {
                    setSelectedAccessoryId('');
                    setSelectedComponentId('');
                  }}
                />
              </>
            ) : design.previewImageUrl ? (
              <SafeImage src={design.previewImageUrl} alt={`Preview ${design.name}`} className="max-w-full max-h-full object-contain" />
            ) : (
              <div className="text-center px-8 text-[#897e8f]">
                <div className="text-5xl mb-3">🐰</div>
                <p className="font-semibold">Chưa có mẫu mascot để thiết kế</p>
                <p className="text-xs mt-2">Hãy thêm Component, Template và kích thước đang hoạt động trong Backend.</p>
              </div>
            )}
          </div>
          {assetStatus.errors && template && (
            <p role="alert" className="absolute top-16 left-4 right-4 text-center text-xs text-[#b42318] z-10">
              Một hoặc nhiều ảnh không hợp lệ hoặc không thể tải. Preview và lưu bị tạm dừng.
            </p>
          )}
          <div className="absolute bottom-4 left-4 right-4 flex justify-end items-end gap-3 z-10">
            <div className="flex gap-2">
              <button title="Tải ảnh PNG" onClick={downloadPng} className="p-2.5 bg-white rounded-xl">
                <ArrowDownToLine size={16} />
              </button>
              <button title="Hoàn tác" onClick={undo} disabled={!historyRef.current.length} className="p-2.5 bg-white rounded-xl disabled:opacity-40">
                <Undo2 size={16} />
              </button>
              <button title="Làm lại" onClick={redo} disabled={!redoRef.current.length} className="p-2.5 bg-white rounded-xl disabled:opacity-40">
                <Redo2 size={16} />
              </button>
              <button title="Đặt lại thiết kế" onClick={reset} disabled={!template} className="p-2.5 bg-white rounded-xl disabled:opacity-40">
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
        </section>

        <aside className="studio-right-panel bg-white rounded-[22px] p-4 md:p-5">
          {selectedComponent && (
            <section className="border-t mt-4 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm truncate pr-2">{selectedComponent.componentName}</h3>
              </div>
              {selectedComponent.supportsRecolor && (
                <label className="block text-xs font-semibold mt-3">Màu Component
                  <input
                    type="color"
                    value={selectedComponent.selectedColor || '#ffffff'}
                    onChange={event => updateComponent(selectedComponentId, { selectedColor: event.target.value })}
                    className="block w-full h-9 mt-1"
                  />
                </label>
              )}
              <p className="mt-3 text-[10px] text-[#897e8f]">Di chuyển, đổi kích thước và xoay trực tiếp trên canvas.</p>
              {!selectedComponent.isRequired && (
                <button
                  type="button"
                  onClick={removeSelectedLayer}
                  className="mt-3 w-full text-[10px] text-[#c95f68] border border-[#f0ccd1] rounded-lg py-2"
                >
                  Tháo Component khỏi thiết kế
                </button>
              )}
            </section>
          )}

          {selectedAccessory && (
            <section className="border-t mt-4 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm truncate pr-2">{selectedAccessory.name}</h3>
                <button
                  onClick={removeSelectedLayer}
                  aria-label="Xóa phụ kiện"
                  className="text-[#d96c75] p-1"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              {(selectedProduct?.available_colors || selectedAccessory.available_colors || []).length > 0 && (
                <label className="block text-xs font-semibold mt-3">Biến thể phụ kiện
                  <select
                    value={selectedAccessory.variant_id}
                    onChange={event => {
                      const variant = (selectedProduct?.available_colors || selectedAccessory.available_colors)
                        .find(item => item.id === event.target.value);
                      if (!variant) return;
                      updateAccessory(selectedAccessoryId, {
                        variant_id: variant.id,
                        selected_color: variant.colorHex || '',
                        unit_price: variant.price,
                        image_url: variant.imageUrl || selectedProduct?.image_url || selectedAccessory.image_url
                      });
                    }}
                    className="block w-full border rounded-lg p-2 mt-1"
                  >
                    {(selectedProduct?.available_colors || selectedAccessory.available_colors).map(variant => (
                      <option key={variant.id} value={variant.id}>{variant.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <p className="mt-3 text-[10px] text-[#897e8f]">Di chuyển, đổi kích thước và xoay trực tiếp trên canvas.</p>
            </section>
          )}

          <section className="border-t mt-4 pt-4">
            <h3 className="font-bold text-sm">Các lớp mascot <span className="text-[#897e8f] font-normal">({combinedLayers.length})</span></h3>
            <div className="max-h-32 overflow-y-auto mt-2 space-y-1">
              {combinedLayers.map((layer, index) => (
                <div
                  key={`${layer.kind}:${layer.id}`}
                  className={`w-full flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs ${
                    (layer.kind === 'component' && selectedComponentId === layer.id)
                    || (layer.kind === 'accessory' && selectedAccessoryId === layer.id)
                      ? 'bg-[#f7eaf1] text-[#8d5272]'
                      : 'hover:bg-[#faf7f9]'
                  }`}
                >
                  <button
                    onClick={() => {
                      if (layer.kind === 'component') {
                        setSelectedComponentId(layer.id);
                        setSelectedAccessoryId('');
                      } else {
                        setSelectedAccessoryId(layer.id);
                        setSelectedComponentId('');
                      }
                    }}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {layer.name}
                  </button>
                  <button aria-label="Đưa ra sau" title="Ra sau" disabled={index === 0} onClick={() => moveLayer(layer.kind, layer.id, -1)} className="px-1 disabled:opacity-30">↓</button>
                  <button aria-label="Đưa lên trước" title="Lên trước" disabled={index === combinedLayers.length - 1} onClick={() => moveLayer(layer.kind, layer.id, 1)} className="px-1 disabled:opacity-30">↑</button>
                  {((layer.kind === 'accessory') || (
                    layer.kind === 'component'
                    && !design.components.find(component => component.componentId === layer.id)?.isRequired
                  )) && (
                    <button
                      type="button"
                      aria-label={`Xóa ${layer.name}`}
                      title="Tháo khỏi thiết kế"
                      onClick={() => {
                        if (layer.kind === 'component') {
                          setSelectedComponentId(layer.id);
                          setSelectedAccessoryId('');
                        } else {
                          setSelectedAccessoryId(layer.id);
                          setSelectedComponentId('');
                        }
                        updateDesign(previous => ({
                          ...previous,
                          components: layer.kind === 'component'
                            ? previous.components.filter(component => component.componentId !== layer.id)
                            : previous.components,
                          items: layer.kind === 'accessory'
                            ? previous.items.filter(item => item.design_item_id !== layer.id)
                            : previous.items
                        }));
                        setSelectedComponentId('');
                        setSelectedAccessoryId('');
                        notify(`Đã tháo ${layer.name} khỏi thiết kế.`);
                      }}
                      className="px-1 text-[#c95f68]"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
              {!combinedLayers.length && <p className="text-[10px] text-[#897e8f]">Chưa có layer trong thiết kế.</p>}
            </div>
          </section>

          <div className="mt-4 border-t pt-4">
            <div className="text-xs font-semibold mb-2">Kích thước mascot</div>
            {sizes.length ? (
              <div className="grid grid-cols-3 gap-2">
                {sizes.map(option => (
                  <button
                    key={option.id}
                    onClick={() => updateTemplateSize(option.id)}
                    disabled={previewOnly}
                    className={`rounded-xl border py-2 text-center disabled:opacity-50 ${design.sizeId === option.id ? 'border-[#ce91b1] bg-[#fbf3f7]' : ''}`}
                  >
                    <span className="block text-xs font-bold">{option.sizeName || `${option.sizeCm} cm`}</span>
                    <span className="text-[9px] text-[#897e8f]">{money(Number(option.basePrice))}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-[#897e8f]">Backend chưa có kích thước mascot đang hoạt động.</p>
            )}
          </div>

          <div className="studio-price-summary mt-4">
            <span>Giá tạm tính</span>
            <b>{displayPrice}</b>
          </div>
          <div className="studio-legacy-actions mt-3">
            <button
              onClick={save}
              disabled={saving || !template || previewOnly || !assetStatus.ready}
              className="w-full border border-[#44364d] rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Save size={14} />{saving ? 'Đang lưu...' : saved ? 'Đã lưu' : 'Lưu thiết kế'}
            </button>
          </div>
          <button
            className="studio-legacy-actions w-full mt-2 rounded-xl bg-[#44364d] text-white py-3 text-sm font-semibold flex justify-center items-center gap-2 disabled:opacity-50"
            onClick={() => buy(false)}
            disabled={!saved || !design.id}
          >
            <ShoppingBag size={16} />Thêm thiết kế vào giỏ
          </button>
        </aside>
      </div>
    </main>
  );
}
