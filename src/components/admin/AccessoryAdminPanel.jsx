import React from 'react';
import { Pencil, Plus, Save } from 'lucide-react';
import { accessoryCategories, components } from '../../data/mockData';
import { createLayerImage, createProductImage } from '../../data/accessoryArtwork';
import { money } from '../common';
import { productService } from '../../services/productService';

const mascotOptions = components
  .filter(component => component.type === 'body')
  .map(component => [component.id, component.name]);

const colors = [
  { name: 'Hồng Sakura', value: '#ed8db6' },
  { name: 'Lavender', value: '#a997d8' },
  { name: 'Xanh mint', value: '#83c9aa' },
  { name: 'Kem sữa', value: '#f0d7a4' },
  { name: 'Đỏ cherry', value: '#e65f76' },
  { name: 'Trắng ngọc trai', value: '#f6f2f4' }
];

const blankProduct = () => ({
  name: '',
  category_id: accessoryCategories[0].id,
  description: '',
  price: 49000,
  stock_quantity: 10,
  available_colors: colors,
  default_color: colors[0].value,
  compatible_mascot_ids: mascotOptions.map(([id]) => id),
  default_x: 125,
  default_y: 100,
  default_scale: 0.5,
  default_rotation: 0,
  default_layer_order: 30,
  customizable: true,
  active: true
});

function readImage(file) {
  if (!['image/svg+xml', 'image/png', 'image/webp', 'image/jpeg'].includes(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh SVG, PNG, WebP hoặc JPEG.');
  }
  if (file.size > 512 * 1024) throw new Error('Dung lượng mỗi ảnh không được vượt quá 512 KB.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Không thể đọc tệp ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function makeSlug(value) {
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export default function AccessoryAdminPanel() {
  const [items, setItems] = React.useState([]);
  const [categories, setCategories] = React.useState(accessoryCategories);
  const [draft, setDraft] = React.useState(null);
  const [newCategory, setNewCategory] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [productResult, categoryResult] = await Promise.all([
        productService.list({ includeHidden: true }),
        productService.categories()
      ]);
      setItems(productResult.data.filter(product => product.category_id));
      setCategories(categoryResult.data);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu phụ kiện.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { load(); }, [load]);

  const updateDraft = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));

  const saveProduct = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const category = categories.find(item => item.id === draft.category_id);
      if (!category) throw new Error('Vui lòng chọn danh mục hợp lệ.');
      const id = draft.id || `ACC${String(
        Math.max(0, ...items.map(item => Number(item.product_id?.replace(/^ACC/, '') || 0))) + 1
      ).padStart(3, '0')}`;
      const artwork = {
        category_id: draft.category_id,
        style_variant: items.length % 3,
        accent_color: colors[(items.length + 2) % colors.length].value
      };
      const defaultColor = draft.default_color || colors[0].value;
      const available_colors = (draft.available_colors?.length ? draft.available_colors : colors)
        .map((color, index) => ({
          ...color,
          variant_id: color.variant_id || `VAR-${id}-${String(index + 1).padStart(2, '0')}`,
          price: Number(draft.price)
        }));
      const product = {
        ...draft,
        id,
        product_id: id,
        variant_id: available_colors.find(color => color.value === defaultColor)?.variant_id || draft.variant_id || `VAR-${id}-01`,
        component_id: draft.component_id || `CMP-${id}`,
        category: 'accessory',
        image: draft.image_url || createProductImage(draft.category_id, defaultColor, artwork.accent_color, artwork.style_variant),
        image_url: draft.image_url || createProductImage(draft.category_id, defaultColor, artwork.accent_color, artwork.style_variant),
        layer_image_url: draft.layer_image_url || createLayerImage(draft.category_id, defaultColor, artwork.accent_color, artwork.style_variant),
        artwork_source: draft.artwork_source || (draft.layer_image_url ? 'uploaded' : 'generated'),
        color: colors.find(color => color.value === defaultColor)?.name || 'Tùy chỉnh',
        default_color: defaultColor,
        available_colors,
        artwork,
        size: 'Mascot 10–30 cm',
        compatible_size_cm: [10, 20, 30],
        stock: Number(draft.stock_quantity),
        stock_quantity: Number(draft.stock_quantity),
        price: Number(draft.price),
        active: draft.active !== false,
        hidden: draft.active === false,
        rating: draft.rating || '5.0',
        reviews: draft.reviews || 0,
        customizable: Boolean(draft.customizable)
      };

      if (draft.id) await productService.update(id, product);
      else await productService.create(product);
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
      await productService.update(product.id, {
        active: product.active === false,
        hidden: product.active !== false
      });
      await load();
    } catch (toggleError) {
      setError(toggleError.message || 'Không thể cập nhật trạng thái sản phẩm.');
    }
  };

  const saveCategory = async event => {
    event.preventDefault();
    const name = newCategory.trim();
    const id = makeSlug(name);
    if (!name || !id || categories.some(category => category.id === id)) return;
    try {
      const next = [...categories, { id, name, icon: '✨' }];
      await productService.saveCategories(next);
      setCategories(next);
      setNewCategory('');
      setError('');
    } catch (categoryError) {
      setError(categoryError.message || 'Không thể lưu danh mục.');
    }
  };

  const deleteCategory = async id => {
    if (items.some(item => item.category_id === id)) {
      setError('Không thể xóa danh mục đang có sản phẩm.');
      return;
    }
    try {
      const next = categories.filter(category => category.id !== id);
      await productService.saveCategories(next);
      setCategories(next);
      setError('');
    } catch (categoryError) {
      setError(categoryError.message || 'Không thể xóa danh mục.');
    }
  };

  return (
    <section className="bg-white rounded-2xl mt-6 p-5">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h2 className="font-bold text-lg">Danh mục phụ kiện · {items.length} sản phẩm</h2>
          <p className="text-xs text-[#897e8f] mt-1">Dữ liệu này được dùng chung bởi Cửa hàng và Mascot Studio.</p>
        </div>
        <button onClick={() => setDraft(blankProduct())} className="bg-[#44364d] text-white rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <Plus size={15} /> Thêm phụ kiện
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-[#d96c75] mt-4">{error}</p>}

      <div className="border rounded-xl p-4 mt-5">
        <h3 className="text-sm font-bold">Quản lý danh mục</h3>
        <div className="flex flex-wrap gap-2 mt-3">
          {categories.map(category => (
            <span key={category.id} className="inline-flex items-center gap-2 rounded-full bg-[#f7f1f5] px-3 py-1.5 text-xs">
              {category.icon} {category.name}
              <button onClick={() => deleteCategory(category.id)} aria-label={`Xóa ${category.name}`} className="text-[#d96c75]">×</button>
            </span>
          ))}
        </div>
        <form onSubmit={saveCategory} className="flex gap-2 mt-3 max-w-sm">
          <input value={newCategory} onChange={event => setNewCategory(event.target.value)} placeholder="Tên danh mục mới" className="border rounded-lg px-3 py-2 text-xs flex-1" />
          <button className="border rounded-lg px-3 text-xs">Thêm</button>
        </form>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm">Đang tải phụ kiện...</p>
      ) : (
        <div className="overflow-x-auto mt-5">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b text-[#897e8f]">
                <th className="py-3">Sản phẩm</th><th>Danh mục</th><th>Giá</th><th>Tồn kho</th><th>Thử trên Mascot</th><th>Trạng thái</th><th />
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
                  <td>{categories.find(category => category.id === product.category_id)?.name || product.category_id}</td>
                  <td>{money(product.price)}</td>
                  <td>{product.stock_quantity ?? product.stock}</td>
                  <td>{product.customizable ? 'Bật' : 'Tắt'}</td>
                  <td>{product.active === false || product.hidden ? 'Đã ẩn' : 'Đang bán'}</td>
                  <td>
                    <div className="flex gap-2 justify-end">
                      <button onClick={() => setDraft({ ...product })} aria-label={`Sửa ${product.name}`} className="p-2 border rounded-lg"><Pencil size={14} /></button>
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
            <h2 className="heading text-2xl font-bold">{draft.id ? 'Sửa phụ kiện' : 'Thêm phụ kiện'}</h2>
            <div className="grid sm:grid-cols-2 gap-4 mt-5">
              <label className="text-xs font-semibold">Tên sản phẩm
                <input required value={draft.name} onChange={event => updateDraft('name', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Danh mục
                <select value={draft.category_id} onChange={event => updateDraft('category_id', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1">
                  {categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold">Giá bán
                <input type="number" min="0" required value={draft.price} onChange={event => updateDraft('price', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold">Tồn kho
                <input type="number" min="0" required value={draft.stock_quantity} onChange={event => updateDraft('stock_quantity', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">Mô tả
                <textarea required value={draft.description} onChange={event => updateDraft('description', event.target.value)} rows="2" className="block w-full border rounded-lg p-2.5 mt-1" />
              </label>
              {[
                ['default_x', 'Vị trí X', 0, 250, 1],
                ['default_y', 'Vị trí Y', 0, 300, 1],
                ['default_scale', 'Kích thước mặc định', 0.1, 2, 0.01],
                ['default_rotation', 'Góc xoay', -180, 180, 1],
                ['default_layer_order', 'Thứ tự lớp', -100, 100, 1]
              ].map(([key, label, min, max, step]) => (
                <label key={key} className="text-xs font-semibold">{label}
                  <input type="number" min={min} max={max} step={step} value={draft[key]} onChange={event => updateDraft(key, Number(event.target.value))} className="block w-full border rounded-lg p-2.5 mt-1" />
                </label>
              ))}
              <label className="text-xs font-semibold">Màu mặc định
                <select value={draft.default_color} onChange={event => updateDraft('default_color', event.target.value)} className="block w-full border rounded-lg p-2.5 mt-1">
                  {colors.map(color => <option key={color.value} value={color.value}>{color.name}</option>)}
                </select>
              </label>
            </div>

              <fieldset className="mt-5">
                <legend className="text-xs font-semibold mb-2">Biến thể màu khả dụng</legend>
                <div className="flex flex-wrap gap-3">
                  {colors.map(color => (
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

            <fieldset className="mt-5">
              <legend className="text-xs font-semibold mb-2">Mascot tương thích</legend>
              <div className="flex flex-wrap gap-3">
                {mascotOptions.map(([id, name]) => (
                  <label key={id} className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={(draft.compatible_mascot_ids || []).includes(id)}
                      onChange={event => updateDraft(
                        'compatible_mascot_ids',
                        event.target.checked
                          ? [...(draft.compatible_mascot_ids || []), id]
                          : draft.compatible_mascot_ids.filter(value => value !== id)
                      )}
                    />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid sm:grid-cols-2 gap-4 mt-5">
              {[
                ['image_url', 'Ảnh sản phẩm'],
                ['layer_image_url', 'Ảnh SVG/PNG nền trong suốt cho Studio']
              ].map(([key, label]) => (
                <label key={key} className="text-xs font-semibold">{label}
                  <input
                    type="file"
                    accept={key === 'layer_image_url' ? 'image/svg+xml,image/png' : 'image/svg+xml,image/png,image/webp,image/jpeg'}
                    onChange={async event => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      try {
                        const image = await readImage(file);
                        setDraft(previous => ({
                          ...previous,
                          [key]: image,
                          ...(key === 'layer_image_url' ? { artwork_source: 'uploaded' } : {})
                        }));
                        setError('');
                      } catch (fileError) {
                        setError(fileError.message);
                      }
                    }}
                    className="block w-full text-xs mt-2"
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 mt-5">
              <label className="flex gap-2 items-center text-xs">
                <input type="checkbox" checked={Boolean(draft.customizable)} onChange={event => updateDraft('customizable', event.target.checked)} />
                Cho phép thử trên Mascot
              </label>
              <label className="flex gap-2 items-center text-xs">
                <input type="checkbox" checked={draft.active !== false} onChange={event => updateDraft('active', event.target.checked)} />
                Hiển thị trong cửa hàng
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-7">
              <button type="button" onClick={() => setDraft(null)} className="border rounded-xl px-4 py-2 text-sm">Hủy</button>
              <button disabled={saving} className="bg-[#44364d] text-white rounded-xl px-4 py-2 text-sm flex gap-2 items-center disabled:opacity-50">
                <Save size={15} />{saving ? 'Đang lưu...' : 'Lưu phụ kiện'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
