import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, PackageCheck, Sparkles, Truck } from 'lucide-react';
import MascotPreview from '../components/MascotPreview';
import CategoryProductGroups from '../components/CategoryProductGroups';
import { SectionTitle, money } from '../components/common';
import { voucherService } from '../services/voucherService';
import { categoryService } from '../services/categoryService';
import { getCategoryDisplayName, getCategoryImage } from '../data/categoryIcons';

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
          <span className="home-hero-eyebrow">WELCOME TO IDOLMATE</span>
          <h1 className="heading home-hero-title">
            Mascot nhà mình,<br />
            <span>xinh theo cách mình.</span>
          </h1>
          <p className="home-hero-description">
            Tự do chọn màu, phối đồ và thêm những phụ kiện yêu thích cho mascot của bạn.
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
  const [categoriesLoading, setCategoriesLoading] = React.useState(true);
  const [categoryError, setCategoryError] = React.useState('');
  const [publicVouchers,setPublicVouchers]=React.useState([]);
  const [voucherError,setVoucherError]=React.useState('');

  React.useEffect(() => {
    let active = true;
    categoryService.list({ includeHidden: false })
      .then(categoryResult => {
        if (active) {
          setCategories(categoryResult.data || []);
          setCategoryError('');
        }
      })
      .catch(error => {
        if (active) setCategoryError(error.message || 'Không thể tải danh mục.');
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });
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
    <main className="home-page">
      <HomeHero />

      {voucherError&&<p role="alert" className="container mt-6 text-sm text-[#d96c75]">{voucherError}</p>}
      {publicVouchers.length>0&&<section className="container home-voucher-section"><SectionTitle eyebrow="Ưu đãi dành cho bạn" title="Mã giảm giá IDOLMATE" link="Xem cửa hàng"/><div className="home-voucher-grid">{publicVouchers.slice(0,4).map(voucher=>{
        const value=voucher.type==='percent'?`${voucher.value}%`:`-${money(voucher.value)}`;
        const copy=async()=>{try{await navigator.clipboard.writeText(voucher.code)}catch{}};
        return <article className="home-voucher-card" key={voucher.id}><div><small>{voucher.name}</small><b>{value}</b><strong>{voucher.code}</strong><span>Đơn tối thiểu {money(voucher.minSubtotal||0)} · đến {voucher.endDate}</span></div><div><button onClick={copy}>Sao chép mã</button><Link to="/shop">Mua sắm ngay</Link></div></article>
      })}</div></section>}

      <section className="container home-category-section">
        <div className="home-category-heading">
          <SectionTitle eyebrow="Find your little thing" title="Khám phá danh mục" link="Xem tất cả" />
        </div>
        <div className="home-category-grid">
          {categories.map(c => (
            <Link key={c.id} to={c.slug === 'custom' || c.id === 'custom' ? '/studio' : `/shop?category=${c.id}`} className="home-category-card">
                <span className="home-category-image" aria-hidden="true">
                  <img src={getCategoryImage(c)} alt="" />
                </span>
                <span className="home-category-name">{getCategoryDisplayName(c)}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="container pb-20">
        <CategoryProductGroups
          categories={categories}
          loadingCategories={categoriesLoading}
          categoryError={categoryError}
        />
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

      <section className="container pt-20 pb-10">
        <SectionTitle eyebrow="Made for your fandom" title="Một thế giới nhỏ của riêng bạn" />
        <div className="grid md:grid-cols-3 gap-4">
          {[['Thiết kế cá nhân hóa', 'Chọn mẫu và phụ kiện đang có trong Mascot Studio.', '🎨'], ['Sản phẩm tuyển chọn', 'Khám phá sản phẩm, giá và tình trạng hàng từ cửa hàng.', '🛍️'], ['Theo dõi đơn hàng', 'Quản lý thanh toán và vận chuyển trong tài khoản IDOLMATE.', '📦']].map(([title, text, icon]) => (
            <article key={title} className="bg-white rounded-[20px] p-6"><div className="text-3xl">{icon}</div><h3 className="font-bold mt-4">{title}</h3><p className="text-sm leading-6 text-[#897e8f] mt-2">{text}</p></article>
          ))}
        </div>
      </section>

      <section className="container home-service-section">
        <div className="home-service-card">
          <svg className="home-service-decoration home-service-decoration-flower" viewBox="0 0 40 40" aria-hidden="true">
            <g fill="#d9a8c0"><circle cx="20" cy="9" r="5"/><circle cx="29" cy="17" r="5"/><circle cx="26" cy="28" r="5"/><circle cx="14" cy="28" r="5"/><circle cx="11" cy="17" r="5"/></g>
            <circle cx="20" cy="19" r="4" fill="#ead7b7"/>
          </svg>
          <svg className="home-service-decoration home-service-decoration-star" viewBox="0 0 40 40" aria-hidden="true">
            <path d="m20 3 4.2 12.8L37 20l-12.8 4.2L20 37l-4.2-12.8L3 20l12.8-4.2L20 3Z" fill="#c7b9e5"/>
          </svg>
          {[[PackageCheck, 'Chọn lọc kỹ càng'], [Truck, 'Giao hàng toàn quốc'], [Heart, 'Gói quà chỉn chu'], [Sparkles, 'Thiết kế độc quyền']].map(([Icon, label]) => (
            <div key={label} className="home-service-promise">
              <span className="home-service-icon"><Icon size={21} strokeWidth={1.8} /></span>
              <p>{label}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
