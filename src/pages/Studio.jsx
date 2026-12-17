import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  Check,
  Copy,
  MoveDown,
  MoveUp,
  RotateCcw,
  Save,
  ShoppingBag,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { accessoryCategories, components, componentTypes } from '../data/mockData';
import { designService } from '../services/designService';
import { money } from '../components/common';
import { useShopStore } from '../stores/useShopStore';
import MascotPreview from '../components/MascotPreview';
import { readJSON, writeJSON } from '../utils/storage';
import { productService } from '../services/productService';
import { useAuthStore } from '../stores/useAuthStore';

const sizes = [
  { id: '10', label: '10 cm', price: 99000 },
  { id: '20', label: '20 cm', price: 179000 },
  { id: '30', label: '30 cm', price: 259000 }
];
const draftKey = 'idolcraft-studio-draft';
const basicTabs = componentTypes.filter(item => item.id !== 'accessory');

const initialDesign = () => ({
  id: '',
  name: 'Mochi của mình',
  body: 'bunny',
  color: 'color0',
  eyes: 'eyes0',
  mouth: 'mouth0',
  size: '20',
  items: []
});

const newDesignItemId = () => globalThis.crypto?.randomUUID?.()
  || `di-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

function layerForProduct(product, designId = '') {
  return {
    design_item_id: newDesignItemId(),
    design_id: designId,
    product_id: product.product_id || product.id,
    variant_id: product.variant_id,
    component_id: product.component_id,
    name: product.name,
    category_id: product.category_id,
    position_x: Number(product.default_x ?? 125),
    position_y: Number(product.default_y ?? 100),
    scale: Number(product.default_scale ?? 0.5),
    rotation: Number(product.default_rotation ?? 0),
    selected_color: product.default_color || product.available_colors?.[0]?.value || '#ed8db6',
    layer_order: Number(product.default_layer_order ?? 30),
    quantity: 1,
    unit_price: Number(product.price || 0),
    image_url: product.image_url || product.image,
    layer_image_url: product.layer_image_url,
    artwork_source: product.artwork_source,
    available_colors: product.available_colors || [],
    artwork: product.artwork,
    compatible_mascot_ids: product.compatible_mascot_ids || []
  };
}

export default function Studio() {
  const [params, setParams] = useSearchParams();
  const queryKey = params.toString();
  const navigate = useNavigate();
  const add = useShopStore(state => state.add);
  const notify = useShopStore(state => state.notify);
  const previewRef = React.useRef(null);
  const dragRef = React.useRef(null);
  const historyRef = React.useRef([]);
  const processedAccessoryRef = React.useRef('');
  const draftTimeoutRef = React.useRef(null);
  const [design, setDesign] = React.useState(initialDesign);
  const [catalog, setCatalog] = React.useState([]);
  const [accessoryTabs, setAccessoryTabs] = React.useState(accessoryCategories);
  const [catalogReady, setCatalogReady] = React.useState(false);
  const [designReady, setDesignReady] = React.useState(false);
  const [catalogError, setCatalogError] = React.useState('');
  const [tab, setTab] = React.useState('body');
  const [zoom, setZoom] = React.useState(1);
  const [selectedAccessoryId, setSelectedAccessoryId] = React.useState('');
  const [saved, setSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.all([productService.list(), productService.categories()])
      .then(([result, categoryResult]) => {
        if (active) {
          setCatalog(result.data);
          setAccessoryTabs(categoryResult.data);
        }
      })
      .catch(() => {
        if (active) setCatalogError('Không tải được danh mục sản phẩm. Vui lòng tải lại trang.');
      })
      .finally(() => {
        if (active) setCatalogReady(true);
      });
    return () => { active = false; };
  }, []);

  React.useEffect(() => {
    if (!catalogReady || designReady) return;
    const designId = new URLSearchParams(queryKey).get('id');
    const savedDesign = designId
      ? readJSON('idolcraft-designs', []).find(item => item.id === designId)
      : null;
    const draft = readJSON(draftKey, null);
    setDesign(savedDesign || draft || initialDesign());
    setDesignReady(true);
  }, [catalogReady, designReady, queryKey]);

  const incomingAccessory = params.get('accessory')
    || params.get('product_id')
    || params.get('component_id');

  React.useEffect(() => {
    if (!designReady || !incomingAccessory || processedAccessoryRef.current === incomingAccessory) return;
    const consumeAccessoryQuery = () => {
      const nextParams = new URLSearchParams(params);
      ['accessory', 'product_id', 'component_id'].forEach(key => nextParams.delete(key));
      setParams(nextParams, { replace: true });
    };
    const product = catalog.find(item => (
      item.product_id === incomingAccessory
      || item.id === incomingAccessory
      || item.component_id === incomingAccessory
    ));
    if (!product) {
      processedAccessoryRef.current = incomingAccessory;
      notify('Không tìm thấy phụ kiện hoặc sản phẩm đã bị ẩn.');
      consumeAccessoryQuery();
      return;
    }
    if (!product.customizable) {
      processedAccessoryRef.current = incomingAccessory;
      notify('Sản phẩm này chưa hỗ trợ thử trên Mascot.');
      consumeAccessoryQuery();
      return;
    }
    if (product.compatible_mascot_ids?.length && !product.compatible_mascot_ids.includes(design.body)) {
      processedAccessoryRef.current = incomingAccessory;
      notify(`${product.name} không tương thích với nhân vật này.`);
      consumeAccessoryQuery();
      return;
    }
    if (!(product.stock_quantity ?? product.stock)) {
      processedAccessoryRef.current = incomingAccessory;
      notify('Phụ kiện này hiện đã hết hàng.');
      consumeAccessoryQuery();
      return;
    }
    processedAccessoryRef.current = incomingAccessory;
    const item = layerForProduct(product);
    setDesign(previous => ({
      ...previous,
      items: [...(previous.items || []), { ...item, design_id: previous.id }]
    }));
    setSelectedAccessoryId(item.design_item_id);
    setSaved(false);
    notify(`Đã thêm ${product.name} vào thiết kế`);
    consumeAccessoryQuery();
  }, [catalog, design.body, designReady, incomingAccessory, notify, params, setParams]);

  React.useEffect(() => {
    if (!designReady) return undefined;
    window.clearTimeout(draftTimeoutRef.current);
    draftTimeoutRef.current = window.setTimeout(() => {
      if (!writeJSON(draftKey, design)) notify('Không thể tự lưu bản nháp trên thiết bị.');
    }, 250);
    return () => window.clearTimeout(draftTimeoutRef.current);
  }, [design, designReady, notify]);

  const size = sizes.find(item => item.id === design.size) || sizes[1];
  const selectedAccessory = (design.items || []).find(item => item.design_item_id === selectedAccessoryId);
  const selectedProduct = selectedAccessory
    ? catalog.find(product => product.product_id === selectedAccessory.product_id || product.id === selectedAccessory.product_id)
    : null;
  const visibleProducts = catalog.filter(product => (
    product.category_id === tab && product.customizable && (product.stock_quantity ?? product.stock) > 0
  ));
  const visibleComponents = components.filter(component => component.type === tab);
  const addOn = Object.entries(design).reduce((sum, [key, id]) => (
    sum + (['body', 'eyes', 'mouth', 'hair', 'outfit', 'accessory', 'color'].includes(key)
      ? components.find(component => component.id === id)?.price || 0
      : 0)
  ), 0);
  const accessoryTotal = (design.items || []).reduce((sum, item) => {
    const product = catalog.find(entry => entry.product_id === item.product_id || entry.id === item.product_id);
    const variant = product?.available_colors?.find(color => color.value === item.selected_color);
    return sum + Number(variant?.price ?? product?.price ?? item.unit_price ?? 0) * (item.quantity || 1);
  }, 0);
  const total = size.price + addOn + accessoryTotal;
  const studioTabs = [...basicTabs, ...accessoryTabs];

  const updateDesign = (updater, record = true) => {
    if (record && designReady) {
      historyRef.current = [...historyRef.current.slice(-19), design];
    }
    setDesign(previous => typeof updater === 'function' ? updater(previous) : updater);
    setSaved(false);
  };

  const updateAccessory = (itemId, changes, record = true) => {
    updateDesign(previous => ({
      ...previous,
      items: (previous.items || []).map(item => (
        item.design_item_id === itemId ? { ...item, ...changes } : item
      ))
    }), record);
  };

  const addAccessory = product => {
    if (!product.customizable) {
      notify('Sản phẩm này chưa hỗ trợ thử trên Mascot.');
      return;
    }
    if (!(product.stock_quantity ?? product.stock)) {
      notify('Phụ kiện này hiện đã hết hàng.');
      return;
    }
    const compatible = product.compatible_mascot_ids || [];
    if (compatible.length && !compatible.includes(design.body)) {
      notify(`${product.name} không tương thích với nhân vật này.`);
      return;
    }
    const nextItem = layerForProduct(product, design.id);
    updateDesign(previous => ({
      ...previous,
      items: [...(previous.items || []), {
        ...nextItem,
        layer_order: Math.max(0, ...(previous.items || []).map(item => item.layer_order || 0)) + 10
      }]
    }));
    setSelectedAccessoryId(nextItem.design_item_id);
    notify(`Đã thêm ${product.name}`);
  };

  const selectComponent = (type, id) => {
    const selected = components.find(component => component.id === id);
    updateDesign(previous => ({
      ...previous,
      [type]: id,
      ...(type === 'body' && selected?.appearance?.defaultColor
        ? { color: selected.appearance.defaultColor }
        : {})
    }));
    if (type === 'body') {
      const incompatible = (design.items || []).filter(item => (
        item.compatible_mascot_ids?.length && !item.compatible_mascot_ids.includes(id)
      ));
      if (incompatible.length) {
        notify(`${incompatible.map(item => item.name).join(', ')} không tương thích với nhân vật mới; phụ kiện được giữ lại trong thiết kế.`);
      }
    }
  };

  const pointerDown = (item, event) => {
    event.preventDefault();
    event.stopPropagation();
    const svg = previewRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      itemId: item.design_item_id,
      startX: event.clientX,
      startY: event.clientY,
      originX: item.position_x,
      originY: item.position_y,
      width: rect.width,
      height: rect.height
    };
    svg.setPointerCapture(event.pointerId);
    setSelectedAccessoryId(item.design_item_id);
    historyRef.current = [...historyRef.current.slice(-19), design];
  };

  const pointerMove = event => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    updateAccessory(drag.itemId, {
      position_x: Math.max(0, Math.min(250, drag.originX + (event.clientX - drag.startX) * 250 / drag.width)),
      position_y: Math.max(0, Math.min(300, drag.originY + (event.clientY - drag.startY) * 300 / drag.height))
    }, false);
  };

  const pointerUp = event => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const moveLayer = (itemId, direction) => {
    const ordered = [...(design.items || [])].sort((left, right) => left.layer_order - right.layer_order);
    const index = ordered.findIndex(item => item.design_item_id === itemId);
    const target = Math.max(0, Math.min(ordered.length - 1, index + direction));
    if (index < 0 || target === index) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    updateDesign(previous => ({
      ...previous,
      items: ordered.map((item, layerIndex) => ({ ...item, layer_order: (layerIndex + 1) * 10 }))
    }));
  };

  const undo = () => {
    const previous = historyRef.current.pop();
    if (previous) {
      setDesign(previous);
      setSaved(false);
    }
  };

  const previewImage = () => {
    if (!previewRef.current) return '';
    const serialized = new XMLSerializer().serializeToString(previewRef.current);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
  };

  const save = async () => {
    const authUser = useAuthStore.getState().user;
    if (!authUser) {
      notify('Vui lòng đăng nhập để lưu thiết kế.');
      navigate('/login', { state: { from: '/studio' } });
      return;
    }
    if (!design.name.trim()) {
      notify('Hãy đặt tên cho mascot của bạn');
      return;
    }
    setSaving(true);
    try {
      const response = await designService.save({
        ...design,
        total,
        basePrice: size.price,
        preview_image: previewImage(),
        savedAt: new Date().toISOString()
      });
      setDesign(response.data);
      setSaved(true);
      notify('Thiết kế đã được lưu 💗');
    } catch (saveError) {
      notify(saveError.message || 'Không thể lưu thiết kế.');
    } finally {
      setSaving(false);
    }
  };

  const buy = async (checkoutNow = false) => {
    if (checkoutNow && !useAuthStore.getState().user) {
      navigate('/login', { state: { from: '/checkout' } });
      return;
    }
    const cartDesign = { ...design, total, preview_image: previewImage() };
    const error = await productService.validateInventory([{
      kind: 'design',
      qty: 1,
      design: cartDesign
    }]);
    if (error) {
      notify(error);
      return;
    }
    add({
      id: `design-${design.id || Date.now()}`,
      kind: 'design',
      name: design.name,
      price: total,
      preview_image: cartDesign.preview_image,
      design: cartDesign,
      size: size.label,
      qty: 1
    });
    navigate(checkoutNow ? '/checkout' : '/cart');
  };

  const downloadPng = () => {
    const svg = previewRef.current;
    if (!svg) {
      notify('Không tìm thấy bản xem trước để xuất ảnh.');
      return;
    }
    const clone = svg.cloneNode(true);
    clone.setAttribute('width', '1000');
    clone.setAttribute('height', '1200');
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 1200;
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      try {
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `idolcraft-${design.name.replace(/\s+/g, '-')}.png`;
        link.click();
        notify('Ảnh PNG đã tải xuống');
      } catch {
        notify('Không thể xuất PNG. Hãy thử tải lại trang.');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Không thể dựng ảnh PNG từ bản xem trước.');
    };
    image.src = url;
  };

  const reset = () => {
    updateDesign(initialDesign());
    setSelectedAccessoryId('');
  };

  const currentLabel = studioTabs.find(item => item.id === tab)?.name
    || basicTabs.find(item => item.id === tab)?.label
    || 'Phụ kiện';

  return (
    <main className="container py-7">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-[10px] uppercase tracking-[.2em] text-[#bd789e] font-bold">Make it yours</p>
          <h1 className="heading text-3xl md:text-4xl font-bold mt-1">Mascot Studio</h1>
        </div>
        <button onClick={() => navigate('/designs')} className="text-sm underline">Thiết kế đã lưu</button>
      </div>

      <div className="grid lg:grid-cols-[190px_minmax(300px,1fr)_340px] gap-4 items-stretch">
        <aside className="bg-white rounded-[22px] p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto lg:max-h-[720px]">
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
        </aside>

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
          </div>
          <div className="w-[72%] max-w-[390px] h-[390px] md:h-[500px] flex items-center justify-center transition-transform">
            <MascotPreview
              design={design}
              zoom={zoom}
              svgRef={previewRef}
              selectedAccessoryId={selectedAccessoryId}
              onAccessorySelect={setSelectedAccessoryId}
              onAccessoryPointerDown={pointerDown}
              onPointerMove={pointerMove}
              onPointerUp={pointerUp}
              onPointerCancel={pointerUp}
            />
          </div>
          <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end gap-3 z-10">
            <div className="bg-white/90 rounded-xl px-3 py-2">
              <p className="text-[10px] text-[#897e8f]">Mascot của bạn</p>
              <b className="heading text-lg">{design.name || 'little friend'}</b>
            </div>
            <div className="flex gap-2">
              <button title="Tải ảnh PNG" onClick={downloadPng} className="p-2.5 bg-white rounded-xl">
                <ArrowDownToLine size={16} />
              </button>
              <button title="Hoàn tác" onClick={undo} disabled={!historyRef.current.length} className="p-2.5 bg-white rounded-xl disabled:opacity-40">
                <Undo2 size={16} />
              </button>
              <button title="Đặt lại thiết kế" onClick={reset} className="p-2.5 bg-white rounded-xl">
                <RotateCcw size={16} />
              </button>
            </div>
          </div>
        </section>

        <aside className="bg-white rounded-[22px] p-4 md:p-5">
          <div className="flex justify-between items-center">
            <h2 className="heading font-bold text-xl">{currentLabel}</h2>
            <span className="text-xs text-[#8e8291]">{visibleProducts.length || visibleComponents.length} lựa chọn</span>
          </div>
          {catalogError && <p role="alert" className="text-xs text-[#d96c75] mt-3">{catalogError}</p>}
          <label className="block text-xs font-semibold mt-4 mb-2">Tên mascot</label>
          <input
            value={design.name}
            onChange={event => updateDesign(previous => ({ ...previous, name: event.target.value }), false)}
            maxLength="28"
            className="w-full border border-[#eee5eb] rounded-xl px-3 py-2.5 outline-none focus:border-[#dfa4c4]"
          />

          <div className="grid grid-cols-2 gap-2 mt-3 max-h-[260px] overflow-y-auto">
            {visibleComponents.map(item => (
              <button
                key={item.id}
                onClick={() => selectComponent(tab, item.id)}
                className={`relative text-left border rounded-xl p-2.5 hover:border-[#dfa4c4] ${design[tab] === item.id ? 'border-[#d89aba] bg-[#fbf4f8]' : ''}`}
              >
                {tab === 'body' ? (
                  <div className="h-16 mb-1">
                    <MascotPreview design={{ body: item.id, color: item.appearance.defaultColor }} showName={false} />
                  </div>
                ) : tab === 'color' ? (
                  <span className="block w-8 h-8 rounded-full border border-black/10" style={{ backgroundColor: item.color }} />
                ) : <div className="text-2xl">{item.emoji}</div>}
                <div className="text-[11px] font-semibold mt-1 leading-4">{item.name}</div>
                <div className="text-[10px] text-[#8c808d]">{item.price ? `+ ${money(item.price)}` : 'Miễn phí'}</div>
                {design[tab] === item.id && <Check size={14} className="absolute right-2 top-2 text-[#b76f93]" />}
              </button>
            ))}

            {visibleProducts.map(product => (
              <article key={product.id} className="border rounded-xl p-2.5">
                <img
                  src={product.image_url || product.image}
                  alt={product.name}
                  className="w-full aspect-square rounded-lg object-cover bg-[#faf3f7]"
                />
                <h3 className="text-[11px] font-semibold mt-2 leading-4">{product.name}</h3>
                <p className="text-[10px] text-[#8c808d] mt-1">{money(product.price)}</p>
                <button onClick={() => addAccessory(product)} className="w-full rounded-lg bg-[#f7eaf1] text-[#8d5272] text-[10px] font-semibold py-2 mt-2">
                  Thêm vào thiết kế
                </button>
              </article>
            ))}
          </div>

          {selectedAccessory && (
            <section className="border-t mt-4 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm truncate pr-2">{selectedAccessory.name}</h3>
                <button onClick={() => updateDesign(previous => ({
                  ...previous,
                  items: previous.items.filter(item => item.design_item_id !== selectedAccessoryId)
                }))} aria-label="Xóa phụ kiện" className="text-[#d96c75] p-1">
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {[
                  ['position_x', 'Vị trí X', 0, 250, 1],
                  ['position_y', 'Vị trí Y', 0, 300, 1],
                  ['scale', 'Kích thước', 0.2, 1.8, 0.01],
                  ['rotation', 'Góc xoay', -180, 180, 1]
                ].map(([key, label, min, max, step]) => (
                  <label key={key} className="text-[10px] text-[#827787]">
                    {label} · {key === 'scale' ? Number(selectedAccessory[key]).toFixed(2) : Math.round(selectedAccessory[key])}
                    <input
                      type="range"
                      min={min}
                      max={max}
                      step={step}
                      value={selectedAccessory[key]}
                      onChange={event => updateAccessory(selectedAccessoryId, { [key]: Number(event.target.value) })}
                      className="block w-full accent-[#bd789e]"
                    />
                  </label>
                ))}
              </div>
              {(selectedProduct?.available_colors || selectedAccessory.available_colors || []).length > 0 && (
                <label className="block text-xs font-semibold mt-3">Màu phụ kiện
                  <select
                    value={selectedAccessory.selected_color}
                    onChange={event => {
                      const variant = (selectedProduct?.available_colors || selectedAccessory.available_colors)
                        .find(color => color.value === event.target.value);
                      updateAccessory(selectedAccessoryId, {
                        selected_color: event.target.value,
                        variant_id: variant?.variant_id || selectedAccessory.variant_id,
                        unit_price: variant?.price ?? selectedProduct?.price ?? selectedAccessory.unit_price
                      });
                    }}
                    className="block w-full border rounded-lg p-2 mt-1"
                  >
                    {(selectedProduct?.available_colors || selectedAccessory.available_colors).map(color => (
                      <option key={color.value} value={color.value}>{color.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex justify-between mt-3">
                <button onClick={() => moveLayer(selectedAccessoryId, -1)} className="flex items-center gap-1 text-[10px] border rounded-lg px-2 py-1.5">
                  <MoveDown size={13} /> Ra sau
                </button>
                <button onClick={() => moveLayer(selectedAccessoryId, 1)} className="flex items-center gap-1 text-[10px] border rounded-lg px-2 py-1.5">
                  <MoveUp size={13} /> Lên trước
                </button>
              </div>
            </section>
          )}

          <section className="border-t mt-4 pt-4">
            <h3 className="font-bold text-sm">Các lớp phụ kiện <span className="text-[#897e8f] font-normal">({(design.items || []).length})</span></h3>
            <div className="max-h-32 overflow-y-auto mt-2 space-y-1">
              {(design.items || []).slice().sort((left, right) => right.layer_order - left.layer_order).map(item => (
                <button
                  key={item.design_item_id}
                  onClick={() => setSelectedAccessoryId(item.design_item_id)}
                  className={`w-full flex justify-between text-left rounded-lg px-2 py-1.5 text-xs ${selectedAccessoryId === item.design_item_id ? 'bg-[#f7eaf1] text-[#8d5272]' : 'hover:bg-[#faf7f9]'}`}
                >
                  <span className="truncate">{item.name}</span><span>{money(item.unit_price)}</span>
                </button>
              ))}
              {!design.items?.length && <p className="text-[10px] text-[#897e8f]">Chưa có phụ kiện. Chọn sản phẩm để thêm.</p>}
            </div>
          </section>

          <div className="mt-4 border-t pt-4">
            <div className="text-xs font-semibold mb-2">Kích thước mascot</div>
            <div className="grid grid-cols-3 gap-2">
              {sizes.map(option => (
                <button
                  key={option.id}
                  onClick={() => updateDesign(previous => ({ ...previous, size: option.id }))}
                  className={`rounded-xl border py-2 text-center ${design.size === option.id ? 'border-[#ce91b1] bg-[#fbf3f7]' : ''}`}
                >
                  <span className="block text-xs font-bold">{option.label}</span>
                  <span className="text-[9px] text-[#897e8f]">{money(option.price)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex justify-between items-center">
            <span className="text-xs text-[#827787]">Tạm tính</span>
            <b className="text-lg">{money(total)}</b>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button onClick={save} disabled={saving} className="border border-[#44364d] rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50">
              <Save size={14} />{saving ? 'Đang lưu...' : saved ? 'Đã lưu' : 'Lưu thiết kế'}
            </button>
            <button onClick={() => updateDesign(previous => ({ ...previous, id: '', name: `${previous.name} bản sao` }))} className="border rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5">
              <Copy size={14} />Nhân bản
            </button>
          </div>
          <button onClick={buy} className="w-full mt-2 rounded-xl bg-[#44364d] text-white py-3 text-sm font-semibold flex justify-center items-center gap-2">
            <ShoppingBag size={16} />Thêm thiết kế vào giỏ
          </button>
          <button onClick={() => buy(true)} className="w-full mt-2 rounded-xl border border-[#44364d] py-2.5 text-sm font-semibold">
            Đặt mua ngay
          </button>
          <p className="text-[10px] text-center text-[#938795] mt-3">
            {money(total)} · Phụ kiện đã được tính trong giá thiết kế.
          </p>
        </aside>
      </div>
    </main>
  );
}
