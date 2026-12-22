import React from 'react';
import { Link } from 'react-router-dom';
import { componentService } from '../services/componentService';
import { blindBoxService } from '../services/blindBoxService';
import { productService } from '../services/productService';
import '../components/admin/admin.css';

const sections = [
  ['shop', 'Sản phẩm Shop'],
  ['components', 'Mascot Components & phụ kiện'],
  ['blind-box', 'Blind Box']
];

function stockDrafts(products) {
  return Object.fromEntries(products.flatMap(product => (
    (product.variants || []).map(variant => [
      String(variant.id),
      String(variant.stockQuantity ?? 0)
    ])
  )));
}

function figureDrafts(series) {
  return Object.fromEntries(series.flatMap(collection => (
    (collection.characters || []).map(figure => [
      `${collection.id}:${figure.backendId}`,
      {
        physicalStock: String(figure.physicalStock ?? figure.stock ?? 0),
        selectStock: String(figure.stock ?? 0),
        randomStock: String(figure.randomStock ?? 0),
        fullSetStock: String(figure.fullSetStock ?? 0)
      }
    ])
  )));
}

function configurationDrafts(series) {
  return Object.fromEntries(series.map(collection => [
    collection.id,
    {
      enabled: Boolean(collection.fullSetEnabled),
      requiresSecret: Boolean(collection.fullSetRequiresSecret),
      figures: Object.fromEntries((collection.fullSetFigures || []).map(figure => [
        String(figure.figureId),
        String(figure.requiredQuantity)
      ]))
    }
  ]));
}

async function loadAllComponents() {
  const first = await componentService.listAdmin({ page: 1, limit: 100 });
  const components = [...(first.data.components || [])];
  for (let page = 2; page <= (first.data.totalPages || 1); page += 1) {
    const result = await componentService.listAdmin({ page, limit: 100 });
    components.push(...(result.data.components || []));
  }
  return components;
}

export default function InventoryAdmin() {
  const [section, setSection] = React.useState('shop');
  const [products, setProducts] = React.useState([]);
  const [components, setComponents] = React.useState([]);
  const [series, setSeries] = React.useState([]);
  const [variantStocks, setVariantStocks] = React.useState({});
  const [figureStocks, setFigureStocks] = React.useState({});
  const [seriesCaps, setSeriesCaps] = React.useState({});
  const [fullSetConfigs, setFullSetConfigs] = React.useState({});
  const [query, setQuery] = React.useState('');
  const [businessFilter, setBusinessFilter] = React.useState('all');
  const [stockFilter, setStockFilter] = React.useState('all');
  const [loading, setLoading] = React.useState(true);
  const [busyKey, setBusyKey] = React.useState('');
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [productResult, componentResult, seriesResult] = await Promise.all([
        productService.listAllCatalog({ includeHidden: true }),
        loadAllComponents(),
        blindBoxService.listAdmin()
      ]);
      const details = await Promise.all(seriesResult.data.map(async collection => (
        (await blindBoxService.getAdmin(collection.id)).data
      )));
      setProducts(productResult.data);
      setComponents(componentResult);
      setSeries(details);
      setVariantStocks(stockDrafts(productResult.data));
      setFigureStocks(figureDrafts(details));
      setSeriesCaps(Object.fromEntries(details.map(collection => [
        collection.id,
        String(collection.randomStock)
      ])));
      setFullSetConfigs(configurationDrafts(details));
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải dữ liệu kho.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { refresh(); }, [refresh]);

  const matchingProducts = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return products.filter(product => {
      const textMatches = !normalizedQuery || [
        product.name,
        product.productCode,
        product.categoryName,
        ...(product.variants || []).flatMap(variant => [variant.sku, variant.name])
      ].some(value => String(value || '').toLocaleLowerCase().includes(normalizedQuery));
      const businessMatches = businessFilter === 'all'
        || (businessFilter === 'active' && product.active && !product.hidden)
        || (businessFilter === 'hidden' && product.hidden)
        || (businessFilter === 'inactive' && !product.hidden && !product.active);
      const stockMatches = stockFilter === 'all'
        || (stockFilter === 'available' && (product.variants || []).some(variant => (
          variant.status === 'ACTIVE' && variant.stockQuantity > 0
        )))
        || (stockFilter === 'sold-out' && !(product.variants || []).some(variant => (
          variant.status === 'ACTIVE' && variant.stockQuantity > 0
        )));
      return textMatches && businessMatches && stockMatches;
    });
  }, [products, query, businessFilter, stockFilter]);

  const matchingComponents = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return components.filter(component => !normalizedQuery || [
      component.componentName,
      component.componentCode,
      component.componentType
    ].some(value => String(value || '').toLocaleLowerCase().includes(normalizedQuery)));
  }, [components, query]);

  const matchingAccessories = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return products.filter(product => product.mascotAccessory && (!normalizedQuery || [
      product.name,
      product.productCode,
      ...(product.variants || []).flatMap(variant => [variant.sku, variant.name])
    ].some(value => String(value || '').toLocaleLowerCase().includes(normalizedQuery))));
  }, [products, query]);

  const matchingSeries = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return series.filter(collection => !normalizedQuery || [
      collection.name,
      collection.slug,
      ...(collection.characters || []).map(figure => figure.name)
    ].some(value => String(value || '').toLocaleLowerCase().includes(normalizedQuery)));
  }, [series, query]);

  const saveVariantStock = async (product, variant) => {
    const id = String(variant.id);
    const quantity = Number(variantStocks[id]);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 2147483647) {
      setError('Tồn kho phải là số nguyên không âm.');
      return;
    }
    const key = `variant:${id}`;
    setBusyKey(key);
    setError('');
    setSuccess('');
    try {
      await productService.updateVariant(product.id, id, { stockQuantity: quantity });
      setSuccess(`Đã cập nhật tồn kho SKU ${variant.sku}.`);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || `Không thể cập nhật SKU ${variant.sku}.`);
    } finally {
      setBusyKey('');
    }
  };

  const saveSeriesCap = async collection => {
    const quantity = Number(seriesCaps[collection.id]);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 2147483647) {
      setError('Giới hạn Random của Series phải là số nguyên không âm.');
      return;
    }
    const key = `series:${collection.id}`;
    setBusyKey(key);
    setError('');
    setSuccess('');
    try {
      await blindBoxService.updateSeries(collection.id, { randomStock: quantity });
      setSuccess(`Đã cập nhật giới hạn Random cho ${collection.name}.`);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || 'Không thể cập nhật giới hạn Random.');
    } finally {
      setBusyKey('');
    }
  };

  const saveFigureStocks = async (collection, figure) => {
    const key = `${collection.id}:${figure.backendId}`;
    const draft = figureStocks[key];
    const physicalStock = Number(draft.physicalStock);
    const selectStock = Number(draft.selectStock);
    const randomStock = Number(draft.randomStock);
    const fullSetStock = Number(draft.fullSetStock);
    const quantities = [physicalStock, selectStock, randomStock, fullSetStock];
    if (quantities.some(value => (
      !Number.isInteger(value) || value < 0 || value > 2147483647
    ))) {
      setError('Tồn kho Figure phải là số nguyên không âm.');
      return;
    }
    if (selectStock + randomStock + fullSetStock > physicalStock) {
      setError('Tổng tồn đã phân bổ không thể vượt quá tồn vật lý.');
      return;
    }
    setBusyKey(`figure:${key}`);
    setError('');
    setSuccess('');
    try {
      await blindBoxService.updateFigure(collection.id, figure.backendId, {
        physicalStock,
        selectStock,
        randomStock,
        fullSetStock
      });
      setSuccess(`Đã cập nhật tồn kho ${figure.name}.`);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || `Không thể cập nhật tồn kho ${figure.name}.`);
    } finally {
      setBusyKey('');
    }
  };

  const saveFullSetConfig = async collection => {
    const draft = fullSetConfigs[collection.id];
    const figures = Object.entries(draft.figures)
      .filter(([, quantity]) => quantity !== null)
      .map(([figureId, quantity]) => ({
        figureId,
        requiredQuantity: Number(quantity)
      }));
    if (draft.enabled && figures.length === 0) {
      setError('Hãy chọn ít nhất một Figure bắt buộc cho Full Set.');
      return;
    }
    const key = `config:${collection.id}`;
    setBusyKey(key);
    setError('');
    setSuccess('');
    try {
      await blindBoxService.updateFullSetConfiguration(collection.id, {
        enabled: draft.enabled,
        requiresSecret: draft.requiresSecret,
        figures
      });
      setSuccess(`Đã lưu cấu hình Full Set cho ${collection.name}.`);
      await refresh();
    } catch (saveError) {
      setError(saveError.message || 'Không thể lưu cấu hình Full Set.');
    } finally {
      setBusyKey('');
    }
  };

  const updateFullSetDraft = (seriesId, update) => setFullSetConfigs(previous => ({
    ...previous,
    [seriesId]: { ...previous[seriesId], ...update }
  }));

  const updateRequirement = (seriesId, figureId, enabled, quantity = '1') => {
    setFullSetConfigs(previous => {
      const current = previous[seriesId];
      const figures = { ...current.figures };
      if (enabled) figures[figureId] = quantity;
      else delete figures[figureId];
      return { ...previous, [seriesId]: { ...current, figures } };
    });
  };

  const heading = sections.find(([id]) => id === section)?.[1];
  return (
    <div className="admin-page">
      <div className="admin-page-toolbar">
        <div><p>Quản lý tồn kho dùng chung với Shop, Studio và Blind Box</p><h2>Quản lý kho</h2></div>
        <button className="admin-primary-button" onClick={refresh} disabled={loading || Boolean(busyKey)}>
          {loading ? 'Đang tải...' : 'Làm mới'}
        </button>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {sections.map(([id, label]) => (
          <button key={id} onClick={() => setSection(id)}
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${section === id ? 'bg-[#44364d] text-white' : 'bg-white text-[#665a6c]'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="admin-table-tools">
        <label><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Tìm trong ${heading}...`} /></label>
        {section === 'shop' && (
          <>
            <select value={businessFilter} onChange={event => setBusinessFilter(event.target.value)}>
              <option value="all">Mọi trạng thái kinh doanh</option>
              <option value="active">Đang kinh doanh</option>
              <option value="hidden">Đã ẩn</option>
              <option value="inactive">Ngừng kinh doanh</option>
            </select>
            <select value={stockFilter} onChange={event => setStockFilter(event.target.value)}>
              <option value="all">Mọi trạng thái tồn</option>
              <option value="available">Còn hàng</option>
              <option value="sold-out">Hết hàng</option>
            </select>
          </>
        )}
      </div>
      {error && <p role="alert" className="admin-error">{error}</p>}
      {success && <p role="status" className="admin-success">{success}</p>}
      {loading ? <div className="admin-loading">Đang tải dữ liệu kho...</div> : (
        <>
          {section === 'shop' && (
            <StockTable
              products={matchingProducts}
              stocks={variantStocks}
              setStocks={setVariantStocks}
              busyKey={busyKey}
              onSave={saveVariantStock}
            />
          )}
          {section === 'components' && (
            <section className="space-y-5">
              <div className="admin-table-card">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-bold">Mascot Components</h3><p className="admin-muted">Chỉ dùng để thiết kế; không có SKU, giá bán hoặc tồn kho Shop.</p></div>
                  <Link className="admin-primary-button" to="/admin/components">Quản lý Components</Link>
                </div>
                <SimpleTable
                  headings={['Component', 'Loại', 'Trạng thái sử dụng']}
                  rows={matchingComponents.map(component => [
                    <span key="name"><b>{component.componentName}</b><small className="block text-[#897e8f]">{component.componentCode}</small></span>,
                    component.componentType,
                    component.status === 'ACTIVE' ? 'Đang sử dụng' : component.status === 'HIDDEN' ? 'Đã ẩn' : 'Ngừng sử dụng'
                  ])}
                  empty="Không tìm thấy Mascot Component."
                />
              </div>
              <div className="admin-table-card">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="font-bold">Phụ kiện thương mại</h3><p className="admin-muted">Phụ kiện dùng chung catalog Shop; tồn kho được quản lý theo SKU.</p></div>
                  <Link className="admin-primary-button" to="/admin/accessories">Quản lý liên kết Studio</Link>
                </div>
                <StockTable
                  products={matchingAccessories}
                  stocks={variantStocks}
                  setStocks={setVariantStocks}
                  busyKey={busyKey}
                  onSave={saveVariantStock}
                />
              </div>
            </section>
          )}
          {section === 'blind-box' && (
            <BlindBoxInventory
              collections={matchingSeries}
              seriesCaps={seriesCaps}
              setSeriesCaps={setSeriesCaps}
              figureStocks={figureStocks}
              setFigureStocks={setFigureStocks}
              fullSetConfigs={fullSetConfigs}
              updateConfig={updateFullSetDraft}
              updateRequirement={updateRequirement}
              busyKey={busyKey}
              onSaveSeries={saveSeriesCap}
              onSaveFigure={saveFigureStocks}
              onSaveConfig={saveFullSetConfig}
            />
          )}
        </>
      )}
    </div>
  );
}

function StockTable({ products, stocks, setStocks, busyKey, onSave }) {
  const variants = products.flatMap(product => (product.variants || []).map(variant => ({
    product,
    variant
  })));
  return (
    <div className="admin-table-card">
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Sản phẩm</th><th>Danh mục</th><th>Biến thể / SKU</th><th>Tồn kho</th><th>Kinh doanh</th><th>Tình trạng tồn</th><th /></tr></thead>
          <tbody>
            {variants.map(({ product, variant }) => {
              const id = String(variant.id);
              const key = `variant:${id}`;
              return (
                <tr key={id}>
                  <td><b>{product.name}</b></td>
                  <td>{product.categoryName || '—'}</td>
                  <td>{variant.name}<small className="block text-[#897e8f]">{variant.sku}</small></td>
                  <td><input aria-label={`Tồn kho ${variant.sku}`} type="number" min="0" step="1"
                    value={stocks[id] ?? variant.stockQuantity}
                    onChange={event => setStocks(previous => ({ ...previous, [id]: event.target.value }))}
                    className="w-24 rounded-lg border px-2 py-1.5" /></td>
                  <td>{product.hidden ? 'Đã ẩn' : product.active ? 'Đang kinh doanh' : 'Ngừng kinh doanh'} · {variant.status === 'ACTIVE' ? 'Biến thể mở bán' : 'Biến thể ngừng bán'}</td>
                  <td>{variant.status !== 'ACTIVE' ? 'Không kinh doanh' : variant.stockQuantity > 0 ? 'Còn hàng' : 'Hết hàng'}</td>
                  <td><button className="admin-primary-button" disabled={busyKey === key}
                    onClick={() => onSave(product, variant)}>
                    {busyKey === key ? 'Đang lưu...' : 'Lưu'}
                  </button></td>
                </tr>
              );
            })}
            {!variants.length && <tr><td colSpan="7" className="py-8 text-center">Không có biến thể phù hợp.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SimpleTable({ headings, rows, empty }) {
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead><tr>{headings.map(heading => <th key={heading}>{heading}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={headings.length} className="py-8 text-center">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function BlindBoxInventory({
  collections,
  seriesCaps,
  setSeriesCaps,
  figureStocks,
  setFigureStocks,
  fullSetConfigs,
  updateConfig,
  updateRequirement,
  busyKey,
  onSaveSeries,
  onSaveFigure,
  onSaveConfig
}) {
  return (
    <div className="space-y-4">
      {collections.map(collection => {
        const config = fullSetConfigs[collection.id];
        return (
          <article key={collection.id} className="admin-table-card">
            <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold">{collection.name}</h3>
                <p className="admin-muted">Series cap Random: {collection.randomStock} · khả dụng hiện tại: {collection.randomAvailableStock} · Full Set: {collection.fullSetAvailableStock}</p>
              </div>
              <div className="flex items-end gap-2">
                <label className="admin-field">Giới hạn Random của Series
                  <input type="number" min="0" step="1" value={seriesCaps[collection.id] ?? collection.randomStock}
                    onChange={event => setSeriesCaps(previous => ({ ...previous, [collection.id]: event.target.value }))} />
                </label>
                <button className="admin-primary-button" disabled={busyKey === `series:${collection.id}`}
                  onClick={() => onSaveSeries(collection)}>
                  {busyKey === `series:${collection.id}` ? 'Đang lưu...' : 'Lưu giới hạn'}
                </button>
              </div>
            </header>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>Figure</th><th>Vật lý</th><th>Select</th><th>Random</th><th>Full Set</th><th>Trạng thái</th><th /></tr></thead>
                <tbody>
                  {collection.characters.map(figure => {
                    const key = `${collection.id}:${figure.backendId}`;
                    const draft = figureStocks[key] || {};
                    return (
                      <tr key={figure.backendId}>
                        <td><b>{figure.name}</b>{figure.secret ? <small className="ml-1 text-[#a75f88]">Secret</small> : null}</td>
                        {['physicalStock', 'selectStock', 'randomStock', 'fullSetStock'].map(field => (
                          <td key={field}>
                            <input aria-label={`${field} ${figure.name}`} type="number" min="0" step="1"
                              value={draft[field] ?? 0}
                              onChange={event => setFigureStocks(previous => ({
                                ...previous,
                                [key]: { ...previous[key], [field]: event.target.value }
                              }))}
                              className="w-20 rounded-lg border px-2 py-1.5" />
                          </td>
                        ))}
                        <td>{figure.status === 'ACTIVE' ? 'Đang sử dụng' : figure.status === 'HIDDEN' ? 'Đã ẩn' : 'Ngừng sử dụng'}</td>
                        <td><button className="admin-primary-button" disabled={busyKey === `figure:${key}`}
                          onClick={() => onSaveFigure(collection, figure)}>
                          {busyKey === `figure:${key}` ? 'Đang lưu...' : 'Lưu tồn'}
                        </button></td>
                      </tr>
                    );
                  })}
                  {!collection.characters.length && <tr><td colSpan="7" className="py-8 text-center">Series chưa có Figure.</td></tr>}
                </tbody>
              </table>
            </div>
            <form className="mt-5 space-y-3 rounded-xl border border-[#eee6ef] bg-[#fffafd] p-4"
              onSubmit={event => { event.preventDefault(); onSaveConfig(collection); }}>
              <div className="flex flex-wrap gap-5">
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={Boolean(config?.enabled)}
                    onChange={event => updateConfig(collection.id, { enabled: event.target.checked })} />
                  Mở bán Full Set
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={Boolean(config?.requiresSecret)}
                    onChange={event => updateConfig(collection.id, { requiresSecret: event.target.checked })} />
                  Full Set bắt buộc có Secret
                </label>
              </div>
              <p className="admin-muted">Chọn Figure bắt buộc và số lượng trong mỗi bộ. Tồn khả dụng được tính từ Full Set pool của các Figure này.</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {collection.characters.filter(figure => figure.status === 'ACTIVE').map(figure => {
                  const quantity = config?.figures?.[figure.backendId];
                  const selected = quantity !== undefined;
                  return (
                    <label key={figure.backendId} className="flex items-center gap-2 rounded-lg border bg-white p-2 text-xs">
                      <input type="checkbox" checked={selected}
                        onChange={event => updateRequirement(collection.id, figure.backendId, event.target.checked)} />
                      <span className="min-w-0 flex-1 truncate">{figure.name}{figure.secret ? ' · Secret' : ''}</span>
                      {selected && <input aria-label={`Số lượng ${figure.name} trong Full Set`} type="number" min="1" step="1"
                        value={quantity}
                        onChange={event => updateRequirement(collection.id, figure.backendId, true, event.target.value)}
                        className="w-16 rounded border px-2 py-1" />}
                    </label>
                  );
                })}
              </div>
              <button className="admin-primary-button" disabled={busyKey === `config:${collection.id}`}>
                {busyKey === `config:${collection.id}` ? 'Đang lưu...' : 'Lưu cấu hình Full Set'}
              </button>
            </form>
          </article>
        );
      })}
      {!collections.length && <div className="admin-empty">Không tìm thấy Blind Box Series.</div>}
    </div>
  );
}
