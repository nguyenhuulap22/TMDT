import { createLayerImage, createProductImage } from './accessoryArtwork.js';

export const categories = [{
  id: 'mascot',
  name: 'Mascot Idol',
  icon: '🐰',
  tone: '#f8e5ed'
}, {
  id: 'doll',
  name: 'Doll Idol',
  icon: '🧸',
  tone: '#eee8f8'
}, {
  id: 'outfit',
  name: 'Trang phục',
  icon: '👗',
  tone: '#e8f1f8'
}, {
  id: 'accessory',
  name: 'Phụ kiện',
  icon: '🎀',
  tone: '#f9eee0'
}, {
  id: 'custom',
  name: 'Tự thiết kế',
  icon: '✨',
  tone: '#e5f2ec'
}];
const names = ['Bunny Star', 'Mochi Bear', 'Cloud Kitty', 'Cherry Dream', 'Lavender Mood', 'Peachy Hoon', 'Starlight Pup', 'Milk Tea Rabbit', 'Daisy Doll', 'Luna Bunny', 'Soda Pop Cat', 'Cotton Candy', 'Pudding Bear', 'Rose Quartz', 'Sweetheart', 'Moonlight', 'Tiny Angel', 'Blueberry', 'Mellow Day', 'Pink Promise', 'Cozy Cloud', 'Little Comet', 'Honey Bunny', 'Velvet Star', 'Dreaming Cat', 'Sugar Plum', 'Boba Buddy', 'Pastel Pop', 'Sunny Side', 'Idol Bloom'];
const photos = ['photo-1559454403-b8fb88521f11', 'photo-1583337130417-3346a1be7dee', 'photo-1535268647677-300dbf3d78d1', 'photo-1543852786-1cf6624b9987', 'photo-1527529482837-4698179dc6ce'];
const baseProducts = names.map((name, i) => ({
  id: `p${i+1}`,
  name,
  category: categories[i % 5].id,
  price: 139000 + (i % 7) * 20000,
  originalPrice: i % 3 === 0 ? 189000 + (i % 5) * 10000 : null,
  rating: (4.7 + (i % 4) * .1).toFixed(1),
  reviews: 32 + (i * 17) % 230,
  badge: i % 6 === 0 ? 'Bán chạy' : i % 4 === 0 ? 'Mới' : i % 3 === 0 ? 'Ưu đãi' : null,
  stock: i === 14 ? 0 : 12 + (i * 7) % 45,
  size: ['10 cm', '15 cm', '20 cm'][i % 3],
  color: ['Hồng phấn', 'Kem sữa', 'Lavender', 'Xanh baby'][i % 4],
  image: `https://images.unsplash.com/${photos[i%photos.length]}?auto=format&fit=crop&w=800&q=85`,
  description: 'Một người bạn nhỏ mềm mại, được chăm chút từ chất liệu đến từng đường may. Món quà đáng yêu dành cho bạn và bias của bạn.'
}));

export const accessoryCategories = [
  { id: 'bows', name: 'Nơ trang trí', icon: '🎀' },
  { id: 'straps', name: 'Dây đeo', icon: '〰️' },
  { id: 'necklaces', name: 'Dây chuyền', icon: '📿' },
  { id: 'glasses', name: 'Kính mắt', icon: '🕶️' },
  { id: 'hats', name: 'Mũ thời trang', icon: '🧢' },
  { id: 'crossbody-bags', name: 'Túi đeo chéo', icon: '👜' },
  { id: 'idol-outfits', name: 'Trang phục idol', icon: '👗' },
  { id: 'stage-items', name: 'Micro & lightstick', icon: '🎤' },
  { id: 'hair-clips', name: 'Kẹp tóc', icon: '🌼' }
];

const accessoryGroups = [
  {
    category_id: 'bows',
    names: ['Nơ hồng Sakura', 'Nơ lavender Dream', 'Nơ caro Cherry', 'Nơ mint Ribbon', 'Nơ ngọc trai Moon', 'Nơ ánh kim Stage'],
    positions: [125, 80, 0.48, 0, 40]
  },
  {
    category_id: 'straps',
    names: ['Dây đeo Starline', 'Dây đeo Cherry Pop', 'Dây đeo Pearl Drop', 'Dây đeo Candy Loop', 'Dây đeo Cloud Stitch'],
    positions: [125, 166, 0.52, 0, 25]
  },
  {
    category_id: 'necklaces',
    names: ['Dây chuyền Heartbeat', 'Dây chuyền Moonbeam', 'Dây chuyền Crystal Drop', 'Dây chuyền Cherry Charm', 'Dây chuyền Starry Night'],
    positions: [125, 190, 0.46, 0, 15]
  },
  {
    category_id: 'glasses',
    names: ['Kính trái tim Blush', 'Kính tròn K-pop', 'Kính ngôi sao Stage', 'Kính oval Honey', 'Kính gọng bạc Idol'],
    positions: [125, 137, 0.54, 0, 50]
  },
  {
    category_id: 'hats',
    names: ['Mũ beret Rosé', 'Mũ bucket Cotton', 'Mũ lưỡi trai Star', 'Mũ nồi Lavender', 'Mũ crown mini'],
    positions: [125, 67, 0.55, 0, 45]
  },
  {
    category_id: 'crossbody-bags',
    names: ['Túi đeo chéo Boba', 'Túi mini Cherry', 'Túi Cloud Pouch', 'Túi Star Stage', 'Túi Heart Pocket'],
    positions: [177, 205, 0.43, 0, 20]
  },
  {
    category_id: 'idol-outfits',
    names: ['Stage Look Pink Bloom', 'Stage Look Blue Hour', 'Stage Look Daisy Pop', 'Stage Look Moonlight', 'Stage Look Cherry Beat', 'Stage Look Mint Wave'],
    positions: [125, 211, 0.95, 0, 10]
  },
  {
    category_id: 'stage-items',
    names: ['Lightstick Heart Beam', 'Lightstick Star Pop', 'Micro mini Starlight', 'Micro pastel Encore'],
    positions: [184, 209, 0.42, -12, 35]
  },
  {
    category_id: 'hair-clips',
    names: ['Kẹp tóc Daisy', 'Kẹp tóc Star Clip', 'Kẹp tóc Cherry Pair', 'Kẹp tóc Pearl Bloom'],
    positions: [88, 98, 0.36, 0, 45]
  }
];

const accessorySwatches = [
  { name: 'Hồng Sakura', value: '#ed8db6' },
  { name: 'Lavender', value: '#a997d8' },
  { name: 'Xanh mint', value: '#83c9aa' },
  { name: 'Kem sữa', value: '#f0d7a4' },
  { name: 'Đỏ cherry', value: '#e65f76' },
  { name: 'Trắng ngọc trai', value: '#f6f2f4' }
];

const accessoryMetadata = Object.fromEntries(accessoryCategories.map(category => [
  category.id,
  category
]));

const mascotIds = ['bunny', 'bear', 'cat', 'foxy', 'ducky', 'dino'];
export const accessoryProducts = accessoryGroups.flatMap(group => {
  const [default_x, default_y, default_scale, default_rotation, default_layer_order] = group.positions;
  const category = accessoryMetadata[group.category_id];
  return group.names.map((name, index) => {
    const number = accessoryGroups.slice(0, accessoryGroups.indexOf(group))
      .reduce((count, item) => count + item.names.length, 0) + index + 1;
    const product_id = `ACC${String(number).padStart(3, '0')}`;
    const defaultColorIndex = (number - 1) % accessorySwatches.length;
    const available_colors = accessorySwatches.map((swatch, colorIndex) => ({
      ...swatch,
      variant_id: `VAR-${product_id}-${String(colorIndex + 1).padStart(2, '0')}`,
      price: 39000 + (number % 5) * 10000
    }));
    const defaultColor = available_colors[defaultColorIndex].value;
    const accent = accessorySwatches[(defaultColorIndex + 3) % accessorySwatches.length].value;
    const artwork = {
      category_id: group.category_id,
      style_variant: index,
      accent_color: accent
    };
    const layer_image_url = createLayerImage(group.category_id, defaultColor, accent, index);
    const image_url = createProductImage(group.category_id, defaultColor, accent, index);
    const description = `${name} theo phong cách Chibi Idol Mascot, Korean Aesthetic và Kawaii. Có thể phối cùng các mascot IdolCraft.`;
    return {
      id: product_id,
      product_id,
      variant_id: available_colors[defaultColorIndex].variant_id,
      component_id: `CMP-${product_id}`,
      name,
      category: 'accessory',
      category_id: group.category_id,
      description,
      price: 39000 + (number % 5) * 10000,
      image: image_url,
      image_url,
      layer_image_url,
      artwork_source: 'generated',
      color: accessorySwatches[defaultColorIndex].name,
      default_color: defaultColor,
      available_colors,
      size: 'Mascot 10–30 cm',
      compatible_size_cm: [10, 20, 30],
      stock: 12 + (number * 7) % 39,
      stock_quantity: 12 + (number * 7) % 39,
      rating: (4.7 + (number % 3) * .1).toFixed(1),
      reviews: 14 + (number * 11) % 120,
      badge: number % 6 === 0 ? 'Mới' : 'Phụ kiện',
      customizable: true,
      compatible_mascot_ids: mascotIds,
      default_x,
      default_y,
      default_scale,
      default_rotation,
      default_layer_order,
      artwork,
      active: true
    };
  });
});

export const products = [...baseProducts, ...accessoryProducts];
export const componentTypes = [{
  id: 'body',
  label: 'Cơ thể',
  icon: '🐻'
}, {
  id: 'color',
  label: 'Màu sắc',
  icon: '🎨'
}, {
  id: 'eyes',
  label: 'Kiểu mắt',
  icon: '👀'
}, {
  id: 'mouth',
  label: 'Kiểu miệng',
  icon: '☺️'
}, {
  id: 'hair',
  label: 'Kiểu tóc',
  icon: '💇'
}, {
  id: 'outfit',
  label: 'Trang phục',
  icon: '👕'
}, {
  id: 'accessory',
  label: 'Phụ kiện',
  icon: '✨'
}];
export const components = [{
  id: 'bunny',
  type: 'body',
  name: 'Thỏ bông',
  emoji: '🐰',
  price: 0,
  color: '#f6dce8',
  appearance: {
    variant: 'bunny',
    defaultColor: 'color0',
    shape: 'M70 83 C47 91 42 117 44 148 L49 217 Q52 246 82 251 L168 251 Q198 246 201 217 L206 148 C208 117 203 91 180 83 Q158 72 125 72 Q92 72 70 83Z',
    earL: 'M75 96 C56 49 61 5 83 16 C106 29 102 73 98 97Z',
    earR: 'M152 96 C148 73 144 29 167 16 C189 5 194 49 175 96Z',
    innerEarL: 'M73 80 C66 49 70 28 80 26 C91 26 94 58 94 83Z',
    innerEarR: 'M157 83 C157 58 159 26 170 26 C181 28 185 48 177 80Z'
  }
}, {
  id: 'bear',
  type: 'body',
  name: 'Gấu mochi',
  emoji: '🐻',
  price: 15000,
  color: '#e6c5a6',
  appearance: {
    variant: 'bear',
    defaultColor: 'color1',
    shape: 'M70 81 C47 92 43 118 45 151 L50 218 Q54 248 82 251 L168 251 Q196 248 200 218 L205 151 C207 118 203 92 180 81 Q155 68 125 68 Q95 68 70 81Z'
  }
}, {
  id: 'cat',
  type: 'body',
  name: 'Mèo mây',
  emoji: '🐱',
  price: 20000,
  color: '#ded5f2',
  appearance: {
    variant: 'cat',
    defaultColor: 'color2',
    shape: 'M67 98 L61 51 Q61 42 69 49 L97 76 Q125 67 153 76 L181 49 Q189 42 189 51 L183 98 Q207 115 205 151 L200 218 Q196 248 168 251 L82 251 Q54 248 50 218 L45 151 Q43 115 67 98Z'
  }
}, {
  id: 'foxy',
  type: 'body',
  name: 'Foxy',
  subtitle: 'Cáo tuyết idol',
  emoji: '🦊',
  price: 25000,
  appearance: {
    variant: 'fox',
    defaultColor: 'color4',
    shoeColor: '#c6d9ec',
    shape: 'M67 100 L50 28 Q48 17 58 23 L107 68 Q125 62 143 68 L192 23 Q202 17 200 28 L183 100 Q207 117 205 151 L200 218 Q196 248 168 251 L82 251 Q54 248 50 218 L45 151 Q43 117 67 100Z',
    innerEarL: 'M68 79 L57 38 L91 69Z',
    innerEarR: 'M159 69 L193 38 L182 79Z',
    tail: 'M177 202 C207 186 215 150 197 130 C193 155 177 168 159 176Z',
    muzzle: 'M98 151 Q125 137 152 151 Q148 177 125 181 Q102 177 98 151Z'
  }
}, {
  id: 'ducky',
  type: 'body',
  name: 'Ducky',
  subtitle: 'Vịt vàng năng động',
  emoji: '🐤',
  price: 20000,
  appearance: {
    variant: 'duck',
    defaultColor: 'color5',
    shoeColor: '#f3a94a',
    shape: 'M72 91 Q88 72 125 72 Q162 72 178 91 Q202 109 204 148 L201 216 Q198 247 169 251 L81 251 Q52 247 49 216 L46 148 Q48 109 72 91Z',
    wingL: 'M59 161 Q35 168 44 199 Q51 214 72 206Z',
    wingR: 'M191 161 Q215 168 206 199 Q199 214 178 206Z',
    crest: 'M111 78 Q101 52 115 47 Q124 45 125 70 Q131 46 140 51 Q149 59 137 80Z',
    beak: 'M106 153 Q125 145 144 153 Q140 169 125 171 Q110 169 106 153Z'
  }
}, {
  id: 'dino',
  type: 'body',
  name: 'Dino',
  subtitle: 'Khủng long xanh tinh nghịch',
  emoji: '🦖',
  price: 30000,
  appearance: {
    variant: 'dino',
    defaultColor: 'color6',
    shoeColor: '#79b98d',
    shape: 'M69 94 L79 81 L88 92 L98 78 L108 90 Q125 69 151 76 L178 55 L181 91 Q204 108 205 150 L200 218 Q196 248 168 251 L82 251 Q54 248 50 218 L45 151 Q43 115 69 94Z',
    tail: 'M177 202 Q212 201 215 175 Q215 162 207 157 Q203 179 178 179Z'
  }
}, ...['Hồng dâu', 'Kem sữa', 'Lavender', 'Xanh baby'].map((x, i) => ({
  id: `color${i}`,
  type: 'color',
  name: x,
  emoji: '●',
  price: i ? 5000 : 0,
  color: ['#f6dce8', '#f1e5d0', '#ded5f2', '#cde4f2'][i]
})), ...[
  { name: 'Trắng tuyết', color: '#f4f3f0' },
  { name: 'Vàng nắng', color: '#f5cb50' },
  { name: 'Xanh mint', color: '#74c89a' }
].map((swatch, i) => ({
  id: `color${i + 4}`,
  type: 'color',
  name: swatch.name,
  emoji: '●',
  price: 0,
  color: swatch.color
})), ...['Mắt long lanh', 'Mắt cười', 'Mắt ngôi sao', 'Mắt ngủ', 'Mắt trái tim'].map((x, i) => ({
  id: `eyes${i}`,
  type: 'eyes',
  name: x,
  emoji: ['🥺', '😊', '🤩', '😴', '😍'][i],
  price: i ? 10000 : 0
})), ...['Miệng cười', 'Miệng chúm chím', 'Miệng mèo', 'Miệng ngạc nhiên'].map((x, i) => ({
  id: `mouth${i}`,
  type: 'mouth',
  name: x,
  emoji: ['ᴗ', '♡', 'ω', 'o'][i],
  price: i ? 5000 : 0
})), ...['Tóc mái bay', 'Tóc xoăn', 'Tóc đôi', 'Tóc ngắn', 'Tóc idol'].map((x, i) => ({
  id: `hair${i}`,
  type: 'hair',
  name: x,
  emoji: ['💇🏻‍♀️', '👩🏻‍🦱', '🎀', '✂️', '✨'][i],
  price: 15000 + i * 3000
})), ...['Áo hoodie', 'Váy angel', 'Đồng phục idol', 'Áo len mohair', 'Hanbok mini', 'Áo thủy thủ', 'Pajama', 'Stage outfit'].map((x, i) => ({
  id: `outfit${i}`,
  type: 'outfit',
  name: x,
  emoji: ['🧥', '👗', '🎤', '🧶', '🥻', '⚓', '🧸', '💫'][i],
  price: 25000 + i * 5000
})), ...['Nơ satin', 'Vương miện', 'Túi mini', 'Kính trái tim', 'Tai nghe', 'Cánh thiên thần', 'Hoa cài tóc', 'Khăn choàng', 'Ngôi sao', 'Trâm ngọc'].map((x, i) => ({
  id: `acc${i}`,
  type: 'accessory',
  name: x,
  emoji: ['🎀', '👑', '👜', '🕶️', '🎧', '🪽', '🌼', '🧣', '⭐', '💎'][i],
  price: 10000 + (i % 4) * 5000
}))];
export const mockUsers = Array.from({
  length: 10
}, (_, i) => ({
  id: `u${i+1}`,
  name: ['Minh Anh', 'Gia Hân', 'Khánh Linh', 'Bảo Ngọc', 'Thảo Nhi', 'Phương Uyên', 'Yến Nhi', 'Hoàng Mai', 'Linh Đan', 'Thanh Hà'][i],
  email: `customer${i+1}@idolcraft.vn`,
  orders: 2 + (i * 3) % 9,
  joined: `2025-0${i%9+1}-12`
}));
export const mockOrders = Array.from({
  length: 20
}, (_, i) => ({
  id: `IC${String(2400+i).padStart(6,'0')}`,
  customer: mockUsers[i % 10].name,
  userId: mockUsers[i % 10].id,
  total: 239000 + (i * 87100) % 900000,
  status: ['Chờ xác nhận', 'Đã xác nhận', 'Đang sản xuất mascot', 'Đang giao hàng', 'Hoàn thành'][i % 5],
  date: `2025-0${i%9+1}-${String(i%27+1).padStart(2,'0')}`,
  items: 1 + i % 4
}));
export const vouchers = [{
  code: 'IDOL10',
  discount: 10,
  type: 'percent',
  min: 200000
}, {
  code: 'WELCOME30',
  discount: 30000,
  type: 'fixed',
  min: 150000
}, {
  code: 'MASCOT15',
  discount: 15,
  type: 'percent',
  min: 300000
}, {
  code: 'PINK50',
  discount: 50000,
  type: 'fixed',
  min: 500000
}, {
  code: 'FREESHIP',
  discount: 25000,
  type: 'fixed',
  min: 199000
}];
