import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { money } from '../components/common';
import SafeImage from '../components/SafeImage';
import { blindBoxService } from '../services/blindBoxService';
import { productService } from '../services/productService';
import { useShopStore } from '../stores/useShopStore';

function mascotCategory(category) {
  const haystack = `${category?.name || ''} ${category?.slug || ''}`.toLowerCase();
  return /mascot|mascots/.test(haystack);
}

export default function Collections() {
  const addProduct = useShopStore(state => state.addProduct);
  const [mascots, setMascots] = React.useState([]);
  const [blindBoxes, setBlindBoxes] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      productService.mainCategories({ includeHidden: false }),
      blindBoxService.listAllPublicBackend()
    ]).then(async ([categoryResult, blindBoxResult]) => {
      const categories = categoryResult.data || [];
      const mascot = categories.find(mascotCategory) || null;
      if (!active) return;
      const [mascotResult, detailedBlindBoxes] = await Promise.all([
        mascot
          ? productService.listCatalog({ categoryId: mascot.id, page: 1, limit: 50 })
          : Promise.resolve({ data: [], total: 0 }),
        Promise.all((blindBoxResult.data || []).map(async series => {
          try {
            const detail = await blindBoxService.getPublicBackend(series.id);
            return { ...series, characters: detail.data.characters || [] };
          } catch {
            return { ...series, characters: [] };
          }
        }))
      ]);
      if (!active) return;
      setMascots((mascotResult.data || []).filter(product =>
        product.status !== 'INACTIVE' && product.status !== 'HIDDEN'
      ));
      setBlindBoxes(detailedBlindBoxes);
      setError('');
    }).catch(loadError => {
      if (active) setError(loadError.message || 'Không thể tải bộ sưu tập.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const buyMascot = product => {
    const variant = (product.variants || []).find(item =>
      item.active !== false && Number(item.stockQuantity) > 0
    );
    if (!variant) return;
    addProduct(product, variant.id, 1);
  };

  return (
    <main className="collections-page">
      <div className="container">
        <header className="collections-hero">
          <div className="collections-hero-copy">
            <p>Bộ sưu tập</p>
            <h1>Những người bạn nhỏ</h1>
          </div>
          <div className="collections-hero-image">
            <SafeImage
              src="/images/collections/collection-mascots.png"
              alt="Mascot thành phẩm"
            />
          </div>
        </header>

        {loading && <p className="collections-state">Đang tải bộ sưu tập...</p>}
        {!loading && error && <p role="alert" className="collections-state collections-error">{error}</p>}

        {!loading && !error && (
          <>
            <section className="collections-section" aria-labelledby="mascot-collections">
              <h2 id="mascot-collections" className="collections-section-title">Mascot thành phẩm</h2>
              <article className="collection-feature">
                <div className="collection-mascot-grid">
                  {mascots.map(product => {
                    const availableVariant = (product.variants || []).find(item =>
                      item.active !== false && Number(item.stockQuantity) > 0
                    );
                    return (
                      <article className="collection-mascot-card" key={product.id}>
                        <Link to={`/product/${product.id}`} className="collection-mascot-image">
                          <SafeImage src={product.image_url || product.image} alt={product.name} />
                        </Link>
                        <div className="collection-mascot-info">
                          <Link to={`/product/${product.id}`}>{product.name}</Link>
                          <b>{money(product.price)}</b>
                          <button
                            type="button"
                            onClick={() => buyMascot(product)}
                            disabled={!availableVariant}
                          >
                            <ShoppingBag size={15} />
                            {availableVariant ? 'Mua ngay' : 'Hết hàng'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                  {!mascots.length && (
                    <p className="collections-empty">Chưa có Mascot thành phẩm đang kinh doanh.</p>
                  )}
                </div>
              </article>
            </section>

            <section className="collections-section" aria-labelledby="blindbox-collections">
              <h2 id="blindbox-collections" className="collections-section-title">Blind Box</h2>
              <div className="collection-blindbox-list">
                {blindBoxes.map(collection => (
                  <article className="collection-blindbox" key={collection.id}>
                    <div className="collection-blindbox-main">
                      <div className="collection-blindbox-poster">
                        <SafeImage src={collection.boxImage} alt={`Hộp ${collection.name}`} />
                      </div>
                      <div className="collection-blindbox-content">
                        <header className="collection-blindbox-caption">
                          <h2>{collection.name}</h2>
                          {collection.subtitle && <p>{collection.subtitle}</p>}
                        </header>
                        <div className="collection-character-grid">
                          {(collection.characters || []).filter(item => !item.secret).map(character => (
                            <article className="collection-character" key={character.id}>
                              <SafeImage src={character.image} alt={character.name} />
                              <b>{character.name}</b>
                              <span>{money(character.price)}</span>
                            </article>
                          ))}
                          {(collection.characters || []).filter(item => item.secret).map(character => (
                            <article className="collection-character collection-character-secret" key={character.id}>
                              <SafeImage src={character.image} alt="Ảnh bí ẩn Secret Edition" />
                              <b>Secret Edition</b>
                              <span>Không bán lẻ</span>
                            </article>
                          ))}
                        </div>
                        <div className="collection-blindbox-actions">
                          <div>
                            <b>Random Box</b>
                            <span>{money(collection.randomPrice)} · còn {collection.randomStock} hộp</span>
                          </div>
                          <div>
                            <b>Select Box</b>
                            <span>Mua mascot thường</span>
                          </div>
                          <div>
                            <b>Full Set</b>
                            <span>{money(collection.fullSetPrice)}</span>
                          </div>
                          <Link to={`/blind-box/${collection.id}`}>
                            Xem & mua <ArrowRight size={15} />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
                {!blindBoxes.length && (
                  <p className="collections-empty">Chưa có bộ sưu tập Blind Box đang kinh doanh.</p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
