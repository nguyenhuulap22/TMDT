import React from 'react';
import { Pencil, Plus, Save } from 'lucide-react';
import {
  accessoryCategories,
  mascot3dColorOptions
} from '../../data/mascot3dCatalog';
import { money } from '../common';
import {
  mascot3dAdminService,
  validateGLBFile,
  validateMascotImage
} from '../../services/mascot3dAdminService';

function blankProduct() {
  return {
    name: '',
    category: 'accessory',
    category_id: 'mascot-headwear',
    description: '',
    price: 49000,
    stock_quantity: 10,
    available_colors: mascot3dColorOptions,
    default_color: 'native',
    model_group_3d: 'Scene',
    color_material_names: [],
    compatible_mascot_ids_3d: [],
    attachment_points_3d: {},
    default_scale_3d: 1,
    customizable: true,
    active: true
  };
}

function selectedPoint(point) {
  if (point?.group) return `group:${point.group}`;
  if (point?.anchor) return `anchor:${point.anchor}`;
  return '';
}

const outfitCategoryIds = new Set([
  'mascot-outfits', 'mascot-shirt', 'mascot-hoodie',
  'mascot-jacket', 'mascot-overalls', 'mascot-dress'
]);

export default function AccessoryAdminPanel() {
  const [items, setItems] = React.useState([]);
  const [mascots, setMascots] = React.useState([]);
  const [categories, setCategories] = React.useState(accessoryCategories);
  const [draft, setDraft] = React.useState(null);
  const [modelFile, setModelFile] = React.useState(null);
  const [imageFile, setImageFile] = React.useState(null);
  const [imagePreview, setImagePreview] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [products, availableMascots] = await Promise.all([
        mascot3dAdminService.listStudioProducts({ includeHidden: true }),
        mascot3dAdminService.listMascots({ includeHidden: true })
      ]);
      setItems(products.filter(product => product.category_id && product.model_url_3d));
      setMascots(availableMascots);
      setCategories(accessoryCategories);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu phụ kiện.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);
  React.useEffect(() => () => {
    if (imagePreview.startsWith('blob:')) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const updateDraft = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));

  const openDraft = product => {
    setDraft(product ? { ...product } : blankProduct());
    setModelFile(null);
    setImageFile(null);
    setImagePreview(product?.image_url || product?.image || '');
    setError('');
  };

  const chooseImage = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      validateMascotImage(file);
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setError('');
    } catch (validationError) {
      event.target.value = '';
      setError(validationError.message);
    }
  };

  const toggleCompatibility = (mascotId, checked) => {
    const currentIds = draft.compatible_mascot_ids_3d || [];
    const nextIds = checked
      ? [...new Set([...currentIds, mascotId])]
      : currentIds.filter(id => id !== mascotId);
    const points = { ...(draft.attachment_points_3d || {}) };
    if (checked && !points[mascotId]) points[mascotId] = {};
    if (!checked) delete points[mascotId];
    setDraft(previous => ({
      ...previous,
      compatible_mascot_ids_3d: nextIds,
      compatible_mascot_ids: nextIds,
      attachment_points_3d: points
    }));
  };

  const selectAttachment = (mascotId, value) => {
    const points = { ...(draft.attachment_points_3d || {}) };
    if (!value) {
      points[mascotId] = {};
    } else {
      const [type, name] = value.split(':');
      points[mascotId] = type === 'group'
        ? { group: name, scale: 1 }
        : { anchor: name, offset: [0, 0, 0], scale: 1 };
    }
    updateDraft('attachment_points_3d', points);
  };

  const setAttachmentOffset = (mascotId, axis, value) => {
    const points = { ...(draft.attachment_points_3d || {}) };
    const point = points[mascotId] || {};
    const offset = [...(point.offset || [0, 0, 0])];
    offset[axis] = Number(value);
    points[mascotId] = { ...point, offset };
    updateDraft('attachment_points_3d', points);
  };

  const saveProduct = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const category = categories.find(item => item.id === draft.category_id);
      if (!category) throw new Error('Vui lòng chọn danh mục hợp lệ.');
      const compatibleIds = draft.compatible_mascot_ids_3d || [];
      if (!compatibleIds.length) throw new Error('Chọn ít nhất một mascot tương thích.');
      const attachmentPoints = draft.attachment_points_3d || {};
      if (compatibleIds.some(id => !attachmentPoints[id]?.group && !attachmentPoints[id]?.anchor)) {
        throw new Error('Chọn điểm gắn 3D cho từng mascot tương thích.');
      }

      if (!draft.id && !modelFile) throw new Error('Vui lòng tải lên mô hình GLB của sản phẩm.');
      if (modelFile) await validateGLBFile(modelFile);
      validateMascotImage(imageFile);
      if (!draft.model_group_3d?.trim()) throw new Error('Nhập tên nhóm GLB cần hiển thị hoặc dùng "Scene".');
      if (!Number.isFinite(Number(draft.price)) || Number(draft.price) < 0) throw new Error('Giá bán không hợp lệ.');
      if (!Number.isInteger(Number(draft.stock_quantity)) || Number(draft.stock_quantity) < 0) {
        throw new Error('Tồn kho phải là số nguyên không âm.');
      }
      const id = draft.id;
      const availableColors = (draft.available_colors?.length
        ? draft.available_colors
        : [mascot3dColorOptions[0]])
        .map((color, index) => ({
          ...color,
          variant_id: color.variant_id || (id ? `VAR-${id}-${String(index + 1).padStart(2, '0')}` : undefined),
          price: Number(draft.price)
        }));
      const defaultColor = draft.default_color || 'native';
      const product = {
        ...draft,
        id: id || undefined,
        product_id: draft.product_id || id || undefined,
        sku: draft.sku || id || undefined,
        variant_id: availableColors.find(color => color.value === defaultColor)?.variant_id || availableColors[0].variant_id,
        component_id: draft.component_id || (id ? `CMP-${id}` : undefined),
        category: outfitCategoryIds.has(draft.category_id) ? 'outfit' : 'accessory',
        image: draft.image_url || draft.image || '',
        image_url: draft.image_url || draft.image || '',
        artwork_source: '3d-model',
        default_color: defaultColor,
        available_colors: availableColors,
        model_group_3d: draft.model_group_3d.trim(),
        color_material_names: draft.color_material_names || [],
        compatible_mascot_ids: compatibleIds,
        compatible_mascot_ids_3d: compatibleIds,
        attachment_points_3d: attachmentPoints,
        default_scale_3d: Number(draft.default_scale_3d || 1),
        size: 'Mascot Chibi Idol',
        stock: Number(draft.stock_quantity),
        stock_quantity: Number(draft.stock_quantity),
        price: Number(draft.price),
        active: draft.active !== false,
        hidden: draft.active === false,
        rating: draft.rating || '5.0',
        reviews: draft.reviews || 0,
        customizable: true
      };

      await mascot3dAdminService.saveStudioProduct(product, { modelFile, imageFile });
      setDraft(null);
      await load();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu sản phẩm phụ kiện.');
    } finally {
      setSaving(false);
    }
  };

  const toggleProduct = async product => {
    try {
      await mascot3dAdminService.saveStudioProduct({
        ...product,
        active: product.active === false,
        hidden: product.active !== false
      });
      await load();
    } catch (toggleError) {
      setError(toggleError.message || 'Không thể cập nhật trạng thái sản phẩm.');
    }
  };

  return (
    <section className="bg-white rounded-2xl mt-6 p-5">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h2 className="font-bold text-lg">Danh mục phụ kiện · {items.length} sản phẩm</h2>
          <p className="text-xs text-[#897e8f] mt-1">Một catalog dùng chung cho Cửa hàng, Admin và Mascot Studio 3D.</p>
        </div>
        <button onClick={() => openDraft(null)} className="bg-[#44364d] text-white rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <Plus size={15} /> Thêm sản phẩm 3D
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-[#d96c75] mt-4">{error}</p>}

      {loading ? (
        <p className="py-10 text-center text-sm">Đang tải phụ kiện...</p>
      ) : (
        <div className="overflow-x-auto mt-5">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b text-[#897e8f]">
                <th className="py-3">Sản phẩm</th><th>Mô hình GLB</th><th>Giá</th><th>Tồn kho</th><th>Mascot tương thích</th><th>Trạng thái</th><th />
              </tr>
            </thead>
            <tbody>
              {items.map(product => (
                <tr key={product.id} className="border-b last:border-0">
                  <td className="py-3">
                    <div className="flex gap-3 items-center">
                      <img src={product.image_url || product.image} alt="" className="w-12 h-12 rounded-lg object-cover bg-[#faf3f7]" />
                      <div><b>{product.name}</b><small className="block text-[#897e8f]">{product.product_id}</small></div>
                    </div>
                  </td>
                  <td>{product.model_group_3d || '—'}</td>
                  <td>{money(product.price)}</td>
                  <td>{product.stock_quantity ?? product.stock}</td>
                  <td>{(product.compatible_mascot_ids_3d || []).map(id => mascots.find(character => character.id === id)?.name || id).join(', ') || '—'}</td>
                  <td>{product.active === false || product.hidden ? 'Đã ẩn' : 'Đang bán'}</td>
                  <td>
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => openDraft(product)} aria-label={`Sửa ${product.name}`} className="p-2 border rounded-lg"><Pencil size={14} /></button>
                      <button onClick={() => toggleProduct(product)} className="p-2 border rounded-lg">
                        {product.active === false || product.hidden ? 'Hiện' : 'Ẩn'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {draft && (
        <div className="fixed inset-0 z-50 bg-[#44364d]/40 grid place-items-center p-4 overflow-y-auto">
          <form onSubmit={saveProduct} className="bg-white rounded-2xl p-6 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <h2 className="heading text-2xl font-bold">{draft.id ? 'Sửa sản phẩm 3D' : 'Thêm sản phẩm 3D'}</h2>
            <div className="grid sm:grid-cols-2 gap-4 mt-5">
              <label className="text-xs font-semibold">Tên sản phẩm
                <input required value={draft.name} onChange={event => updateDraft('name', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Danh mục
                <select value={draft.category_id} onChange={event => setDraft(previous => ({
                  ...previous,
                  category_id: event.target.value,
                  category: outfitCategoryIds.has(event.target.value) ? 'outfit' : 'accessory'
                }))} className="block w-full border rounded-lg p-2.5 mt-1">
                  {categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Mô hình 3D thực tế (GLB) · tối đa 50 MB
                <input required={!draft.id} type="file" accept=".glb,model/gltf-binary" onChange={event => setModelFile(event.target.files?.[0] || null)} className="block w-full border rounded-lg p-2.5 mt-1" />
                <small className="mt-1 block font-normal text-[#897e8f]">{modelFile?.name || (draft.model_url_3d ? `Hiện tại: ${String(draft.model_url_3d).split('/').pop()}` : 'Tải GLB của sản phẩm lên')}</small>
              </label>
              <label className="text-xs font-semibold">Giá bán
                <input type="number" min="0" required value={draft.price} onChange={event => updateDraft('price', Number(event.target.value))} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Tồn kho
                <input type="number" min="0" required value={draft.stock_quantity} onChange={event => updateDraft('stock_quantity', Number(event.target.value))} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Tỷ lệ kích thước
                <input type="number" min="0.1" max="3" step="0.01" value={draft.default_scale_3d || 1} onChange={event => updateDraft('default_scale_3d', Number(event.target.value))} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Tên nhóm trong GLB
                <input required value={draft.model_group_3d || 'Scene'} onChange={event => updateDraft('model_group_3d', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Tên vật liệu cho phép đổi màu
                <input value={(draft.color_material_names || []).join(', ')} onChange={event => updateDraft('color_material_names', event.target.value.split(',').map(name => name.trim()).filter(Boolean))} placeholder="Ví dụ: Bow fabric, Ribbon" className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Ảnh sản phẩm · PNG, JPEG, WebP · tối đa 5 MB
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseImage} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">Mô tả
                <textarea required value={draft.description} onChange={event => updateDraft('description', event.target.value)} rows="2" className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              {imagePreview && <img src={imagePreview} alt="Xem trước sản phẩm" className="h-24 w-24 rounded-lg object-cover sm:col-span-2" />}
            </div>

            <fieldset className="mt-5">
              <legend className="text-xs font-semibold mb-2">Mascot tương thích và điểm gắn</legend>
              <div className="space-y-3">
                {mascots.map(character => {
                  const { id, name } = character;
                  const compatible = (draft.compatible_mascot_ids_3d || []).includes(id);
                  const point = draft.attachment_points_3d?.[id];
                  const choices = [
                    ...character.availableAccessoryGroups.map(group => [`group:${group}`, `Nhóm ${group}`]),
                    ...character.anchors.map(anchor => [`anchor:${anchor}`, anchor])
                  ];
                  return (
                    <div key={id} className="grid sm:grid-cols-[180px_1fr] gap-3 items-center">
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" checked={compatible} onChange={event => toggleCompatibility(id, event.target.checked)} />
                        {name}
                      </label>
                      {compatible && (
                        <div className="grid gap-2">
                          <select
                            required
                            value={selectedPoint(point)}
                            onChange={event => selectAttachment(id, event.target.value)}
                            className="border rounded-lg p-2.5 text-xs"
                          >
                            <option value="">Chọn điểm gắn mặc định...</option>
                            {choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select>
                          <div className="grid grid-cols-3 gap-2">
                            {[0, 1, 2].map((axis, index) => (
                              <label key={axis} className="text-[10px] text-[#897e8f]">Offset {['X', 'Y', 'Z'][index]}
                                <input type="number" step="0.01" value={point?.offset?.[axis] ?? 0} onChange={event => setAttachmentOffset(id, axis, event.target.value)} className="mt-1 w-full rounded border p-2 text-xs" />
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="mt-5">
              <legend className="text-xs font-semibold mb-2">Biến thể màu khả dụng</legend>
              <div className="flex flex-wrap gap-3">
                {mascot3dColorOptions.map(color => (
                  <label key={color.value} className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={(draft.available_colors || []).some(item => item.value === color.value)}
                      onChange={event => updateDraft(
                        'available_colors',
                        event.target.checked
                          ? [...(draft.available_colors || []), color]
                          : draft.available_colors.filter(item => item.value !== color.value)
                      )}
                    />
                    {color.name}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid sm:grid-cols-2 gap-4 mt-5">
              <label className="text-xs font-semibold">Màu mặc định
                <select value={draft.default_color || 'native'} onChange={event => updateDraft('default_color', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1">
                  {(draft.available_colors || []).map(color => <option key={color.value} value={color.value}>{color.name}</option>)}
                </select>
              </label>
              <label className="flex gap-2 items-center text-xs">
                <input type="checkbox" checked={draft.active !== false} onChange={event => updateDraft('active', event.target.checked)} />
                Hiển thị trong cửa hàng
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-7">
              <button type="button" onClick={() => setDraft(null)} className="border rounded-xl px-4 py-2 text-sm">Hủy</button>
              <button disabled={saving} className="bg-[#44364d] text-white rounded-xl px-4 py-2 text-sm flex gap-2 items-center disabled:opacity-50">
                <Save size={15} />{saving ? 'Đang lưu...' : 'Lưu sản phẩm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
