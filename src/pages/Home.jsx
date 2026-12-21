import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, PackageCheck, Sparkles, Truck } from 'lucide-react';
import MascotPreview from '../components/MascotPreview';
import { ProductCard, SectionTitle, money } from '../components/common';
import { productService } from '../services/productService';
import { voucherService } from '../services/voucherService';
import { categoryService } from '../services/categoryService';

function HomeHero() {
  const mainMascot = {
    body: 'bunny',
    color: 'color0',
    eyes: 'eyes4',
    mouth: 'mouth1',
    outfit: 'outfit1',
    accessory: 'acc1',
    items: []
  };

  return (
    <section className="container pt-7">
      <div className="home-hero grid md:grid-cols-[0.92fr_1.08fr]">
        <div className="home-hero-copy">
          <span className="home-hero-eyebrow">Mascot Studio · Personal idol world</span>
          <h1 className="heading home-hero-title">
            Mascot riêng,<br />
            <span>đúng chất bạn.</span>
          </h1>
          <p className="home-hero-description">
            Thiết kế mascot idol cá nhân hóa — từ dáng, màu sắc đến outfit và phụ kiện — rồi biến ý tưởng thành người bạn sưu tầm của riêng bạn.
          </p>
          <div className="home-hero-actions">
            <Link to="/studio" className="home-hero-primary">
              Thiết kế ngay <ArrowRight size={17} />
            </Link>
            <Link to="/shop" className="home-hero-secondary">Khám phá cửa hàng</Link>
          </div>
          <div className="home-hero-features">
            <span><Sparkles size={15} /> Cá nhân hóa mascot</span>
            <span><Heart size={15} /> Phối đồ & phụ kiện</span>
            <span><PackageCheck size={15} /> Blind Box sưu tầm</span>
          </div>
        </div>

        <div className="home-hero-visual" aria-label="Bản xem trước Mascot Studio">
          <div className="hero-orbit hero-orbit-one" />
          <div className="hero-orbit hero-orbit-two" />
          <div className="hero-main-card">
            <div className="hero-card-label">My little idol</div>
            <MascotPreview design={mainMascot} showName={false} zoom={1.04} />
          </div>
          <div className="hero-mini-card hero-mini-left">
            <MascotPreview design={{ body: 'cat', color: 'color2', eyes: 'eyes1', mouth: 'mouth0', outfit: 'outfit0', items: [] }} showName={false} zoom={0.9} />
          </div>
          <div className="hero-mini-card hero-mini-right">
            <MascotPreview design={{ body: 'foxy', color: 'color4', eyes: 'eyes3', mouth: 'mouth2', accessory: 'acc0', items: [] }} showName={false} zoom={0.9} />
          </div>
          <div className="hero-badge hero-badge-one">Custom Design</div>
          <div className="hero-badge hero-badge-two">Blind Box</div>
          <div className="hero-badge hero-badge-three">Accessories</div>
          <div className="hero-new-badge">New Collection ✦</div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [categories, setCategories] = React.useState([]);
  const [products, setProducts] = React.useState([]);
  const [productError, setProductError] = React.useState('');
  const [publicVouchers,setPublicVouchers]=React.useState([]);
  const [voucherError,setVoucherError]=React.useState('');

  React.useEffect(() => {
    let active = true;
    const load = () => Promise.all([productService.listCatalog({ limit: 12, page: 1 }), categoryService.list({ includeHidden: false })])
      .then(([productResult, categoryResult]) => {
        if (active) {
          setProducts(productResult.data || []);
          setCategories(categoryResult.data || []);
          setProductError('');
        }
      })
      .catch(error => {
        if (active) setProductError(error.message || 'Không thể tải sản phẩm nổi bật hoặc danh mục.');
      });
    load();
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const load = () => voucherService.listPublic()
      .then(result => {
        if (active) {
          setPublicVouchers(result.data || result || []);
          setVoucherError('');
        }
      })
      .catch(error => {
        if (active) setVoucherError(error.message || 'Không thể tải ưu đãi từ Backend.');
      });
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main>
      <HomeHero />

      {voucherError&&<p role="alert" className="container mt-6 text-sm text-[#d96c75]">{voucherError}</p>}
      {publicVouchers.length>0&&<section className="container home-voucher-section"><SectionTitle eyebrow="Ưu đãi dành cho bạn" title="Mã giảm giá IDOLMATE" link="Xem cửa hàng"/><div className="home-voucher-grid">{publicVouchers.slice(0,4).map(voucher=>{
        const value=voucher.type==='percent'?`${voucher.value}%`:`-${money(voucher.value)}`;
        const copy=async()=>{try{await navigator.clipboard.writeText(voucher.code)}catch{}};
        return <article className="home-voucher-card" key={voucher.id}><div><small>{voucher.name}</small><b>{value}</b><strong>{voucher.code}</strong><span>Đơn tối thiểu {money(voucher.minSubtotal||0)} · đến {voucher.endDate}</span></div><div><button onClick={copy}>Sao chép mã</button><Link to="/shop">Mua sắm ngay</Link></div></article>
      })}</div></section>}

      <section className="container py-20">
        <SectionTitle eyebrow="Find your little thing" title="Khám phá danh mục" link="Xem tất cả" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {categories.map(c => (
            <Link key={c.id} to={c.slug === 'custom' || c.id === 'custom' ? '/studio' : `/shop?category=${c.id}`} className="group rounded-[20px] p-5 md:p-6 text-center hover:-translate-y-1 transition-transform" style={{ background: c.tone }}>
              <div className="text-[52px] md:text-[65px] group-hover:scale-110 transition-transform">{c.icon}</div>
              <div className="font-semibold mt-2">{c.name}</div>
              <div className="text-[11px] text-[#817486] mt-1">Khám phá ngay ↗</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="container pb-20">
        <SectionTitle eyebrow="The fan favorites" title="Được yêu thích nhất" link="Tất cả sản phẩm" />
        {productError ? <p role="alert" className="text-sm text-[#d96c75]">{productError}</p> :
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-8">
            {products.slice(0, 4).map(p => <ProductCard key={p.id} product={p} />)}
          </div>}
      </section>

      <section id="collection" className="container pb-20">
        <div className="grid md:grid-cols-2 gap-5">
          <div className="rounded-[26px] bg-[#e4edf3] min-h-[300px] p-8 md:p-12 flex flex-col justify-between overflow-hidden relative">
            <div className="relative z-10"><span className="text-[10px] uppercase tracking-[.2em]">New drop · 2025</span><h3 className="heading text-4xl font-bold mt-3">Soft days,<br />soft friends.</h3><Link to="/shop" className="inline-flex items-center gap-2 mt-6 font-semibold text-sm">Khám phá ngay <ArrowRight size={16} /></Link></div>
            <span className="absolute -right-4 bottom-0 text-[150px] opacity-35">🧸</span>
          </div>
          <div className="rounded-[26px] bg-[#f7e7df] min-h-[300px] p-8 md:p-12 flex flex-col justify-between overflow-hidden relative">
            <div className="relative z-10"><span className="text-[10px] uppercase tracking-[.2em]">A small gift for you</span><h3 className="heading text-4xl font-bold mt-3">Tìm món quà<br />đúng chất bạn.</h3><p className="text-sm mt-3">Khám phá ưu đãi đang hoạt động từ IDOLMATE.</p><Link to="/shop" className="inline-flex items-center gap-2 mt-5 font-semibold text-sm">Mua sắm <ArrowRight size={16} /></Link></div>
            <span className="absolute -right-4 bottom-0 text-[150px] opacity-35">🎀</span>
          </div>
        </div>
      </section>

      <section id="about" className="bg-[#f2ecf4] py-16">
        <div className="container grid md:grid-cols-[.8fr_1.2fr] gap-12 items-center">
          <div>
            <p className="text-[10px] uppercase tracking-[.22em] text-[#bd789e] font-bold">Meet Mascot Studio</p>
            <h2 className="heading text-4xl md:text-5xl font-bold mt-3">Một người bạn,<br />do chính bạn tạo nên.</h2>
            <p className="leading-7 text-[#776c7c] mt-5">Chọn dáng, phối màu, thêm phụ kiện yêu thích — xem mascot thay đổi ngay trước mắt và gửi người bạn ấy về nhà.</p>
            <Link to="/studio" className="inline-flex mt-6 bg-[#44364d] text-white rounded-full px-6 py-3 items-center gap-2">Bắt đầu sáng tạo <ArrowRight size={16} /></Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[['01', 'Chọn cơ thể', 'Tìm dáng mascot hợp gu'], ['02', 'Mix màu & outfit', 'Phối từng chi tiết'], ['03', 'Thêm phụ kiện', 'Hoàn thiện cá tính'], ['04', 'Đặt làm riêng', 'Gửi mascot về nhà']].map((x, i) => (
              <div key={x[0]} className="bg-white rounded-2xl p-5 md:p-7"><span className="text-[#bd789e] font-bold text-xs">STEP {x[0]}</span><div className="text-3xl mt-4">{['🐰', '🎨', '✨', '📦'][i]}</div><b className="block mt-3">{x[1]}</b><span className="text-xs text-[#897e8f]">{x[2]}</span></div>
            ))}
          </div>
        </div>
      </section>

      <section className="container py-20">
        <SectionTitle eyebrow="Made for your fandom" title="Một thế giới nhỏ của riêng bạn" />
        <div className="grid md:grid-cols-3 gap-4">
          {[['Thiết kế cá nhân hóa', 'Chọn mẫu và phụ kiện đang có trong Mascot Studio.', '🎨'], ['Sản phẩm tuyển chọn', 'Khám phá sản phẩm, giá và tình trạng hàng từ cửa hàng.', '🛍️'], ['Theo dõi đơn hàng', 'Quản lý thanh toán và vận chuyển trong tài khoản IDOLMATE.', '📦']].map(([title, text, icon]) => (
            <article key={title} className="bg-white rounded-[20px] p-6"><div className="text-3xl">{icon}</div><h3 className="font-bold mt-4">{title}</h3><p className="text-sm leading-6 text-[#897e8f] mt-2">{text}</p></article>
          ))}
        </div>
      </section>

      <div className="container pb-10 grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
        {[[PackageCheck, 'Chọn lọc kỹ càng'], [Truck, 'Giao hàng toàn quốc'], [Heart, 'Gói quà chỉn chu'], [Sparkles, 'Thiết kế độc quyền']].map(([Icon, label]) => (
          <div key={label} className="p-5"><Icon className="mx-auto text-[#bc7ca0]" size={23} /><p className="text-xs font-semibold mt-3">{label}</p></div>
        ))}
      </div>
    </main>
  );
}
