import mascotReferences from './idolmate_reference_mascots.json';

const mascotPrices = [179000, 199000, 194000, 204000];
const modelRoot = '/models/accessories/';
const previewRoot = `${import.meta.env.BASE_URL}models/accessories/previews/`;
const blueFishId = 'idolmate-bluefish';
const studyBearId = 'idolmate-studybear';

export const mascot3dCharacters = mascotReferences.map((reference, index) => ({
  ...reference,
  thumbnailUrl: `${import.meta.env.BASE_URL}${reference.thumbnailUrl.replace(/^\//, '')}`,
  modelAsset: reference.modelUrl.split('/').pop(),
  availableAccessoryGroups: reference.accessories.map(accessory => accessory.node),
  price: mascotPrices[index]
}));

export const accessoryCategories = [
  { id: 'mascot-outfits', name: 'Trang phục', icon: '👕' },
  { id: 'mascot-shirt', name: 'Áo thun', icon: '👕' },
  { id: 'mascot-hoodie', name: 'Áo hoodie', icon: '🧥' },
  { id: 'mascot-jacket', name: 'Áo khoác', icon: '🧥' },
  { id: 'mascot-overalls', name: 'Quần yếm', icon: '🩳' },
  { id: 'mascot-dress', name: 'Váy', icon: '👗' },
  { id: 'mascot-bows', name: 'Nơ', icon: '🎀' },
  { id: 'mascot-necklaces', name: 'Dây chuyền', icon: '📿' },
  { id: 'mascot-scarves', name: 'Khăn choàng', icon: '🧣' },
  { id: 'mascot-glasses', name: 'Mắt kính', icon: '👓' },
  { id: 'mascot-headwear', name: 'Mũ', icon: '🧢' },
  { id: 'mascot-backpacks', name: 'Balô', icon: '🎒' },
  { id: 'mascot-crossbody-bags', name: 'Túi đeo chéo', icon: '👜' },
  { id: 'mascot-headphones', name: 'Tai nghe', icon: '🎧' },
  { id: 'mascot-straps', name: 'Dây đeo', icon: '🪢' },
  { id: 'mascot-bags', name: 'Túi & balô', icon: '🎒' },
  { id: 'mascot-shoes', name: 'Giày', icon: '👢' },
  { id: 'mascot-toys', name: 'Đồ chơi', icon: '🛡️' },
  { id: 'mascot-charms', name: 'Phụ kiện nhỏ', icon: '🍊' },
  { id: 'mascot-audio', name: 'Âm nhạc', icon: '🎧' }
];

export const mascot3dColorOptions = [
  { name: 'Màu gốc', value: 'native', hex: '#dca363' },
  { name: 'Hồng Sakura', value: '#ed8db6', hex: '#ed8db6' },
  { name: 'Lavender', value: '#a997d8', hex: '#a997d8' },
  { name: 'Xanh mint', value: '#83c9aa', hex: '#83c9aa' },
  { name: 'Kem sữa', value: '#f0d7a4', hex: '#f0d7a4' },
  { name: 'Đỏ cherry', value: '#e65f76', hex: '#e65f76' },
  { name: 'Xanh baby', value: '#8bb8df', hex: '#8bb8df' }
];

const productDetails = {
  'capybara-orange': {
    sku: 'M3D-CAP-ORANGE', categoryId: 'mascot-charms', category: 'accessory',
    name: 'Quả cam mini', price: 39000, colorMaterials: ['Orange peel'],
    scale: 1, description: 'Quả cam 3D tươi sáng, được căn chỉnh riêng để phối cùng Capybara.'
  },
  'capybara-overalls': {
    sku: 'M3D-CAP-OVERALLS', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Quần yếm Capybara', price: 89000, colorMaterials: ['Overalls | cream'],
    scale: 1, description: 'Quần yếm 3D vừa vặn với Capybara, giữ nguyên các chi tiết đường may.'
  },
  'capybara-shirt': {
    sku: 'M3D-CAP-SHIRT', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Áo vàng Capybara', price: 79000, colorMaterials: ['Shirt | golden yellow'],
    scale: 1, description: 'Áo vàng 3D được thiết kế và căn chỉnh theo phom Capybara.'
  },
  'vikingpanda-belt': {
    sku: 'M3D-VP-BELT', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Thắt lưng Viking', price: 49000, colorMaterials: ['Leather | dark brown'],
    scale: 1, description: 'Thắt lưng da và khóa đồng dành riêng cho VikingPanda.'
  },
  'vikingpanda-boots': {
    sku: 'M3D-VP-BOOTS', categoryId: 'mascot-shoes', category: 'accessory',
    name: 'Giày Viking', price: 69000, colorMaterials: ['Leather | russet'],
    scale: 1, description: 'Đôi giày Viking 3D được căn chỉnh theo tỷ lệ chân của VikingPanda.'
  },
  'vikingpanda-helmet': {
    sku: 'M3D-VP-HELMET', categoryId: 'mascot-headwear', category: 'accessory',
    name: 'Mũ sừng Viking', price: 79000, colorMaterials: ['Helmet steel'],
    scale: 1, description: 'Mũ sừng với các chi tiết kim loại, đặt đúng vị trí trên đầu VikingPanda.'
  },
  'vikingpanda-shield': {
    sku: 'M3D-VP-SHIELD', categoryId: 'mascot-toys', category: 'accessory',
    name: 'Khiên đồ chơi Viking', price: 69000, colorMaterials: ['Steel edge'],
    scale: 1, description: 'Khiên đồ chơi 3D được gắn đúng điểm cầm của VikingPanda.'
  },
  'vikingpanda-toysword': {
    sku: 'M3D-VP-SWORD', categoryId: 'mascot-toys', category: 'accessory',
    name: 'Kiếm đồ chơi Viking', price: 69000, colorMaterials: ['Blade silver'],
    scale: 1, description: 'Kiếm đồ chơi nhẹ nhàng, căn chỉnh theo tay VikingPanda.'
  },
  'vikingpanda-trousers': {
    sku: 'M3D-VP-TROUSERS', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Quần Viking', price: 79000, colorMaterials: ['Leather | russet'],
    scale: 1, description: 'Quần Viking 3D ôm vừa phần thân dưới của VikingPanda.'
  },
  'vikingpanda-tunic': {
    sku: 'M3D-VP-TUNIC', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Áo Viking', price: 89000, colorMaterials: ['Tunic | tan'],
    scale: 1, description: 'Áo tunic Viking có cổ và đường viền rõ nét, được căn chỉnh riêng.'
  },
  'studybear-backpack': {
    sku: 'M3D-SB-BACKPACK', categoryId: 'mascot-bags', category: 'accessory',
    name: 'Balô StudyBear', price: 89000, colorMaterials: ['Backpack gold'],
    scale: 1, shareWithBlueFish: true,
    description: 'Balô 3D có quai và túi trước, tương thích với StudyBear và BlueFish.'
  },
  'studybear-glasses': {
    sku: 'M3D-SB-GLASSES', categoryId: 'mascot-glasses', category: 'accessory',
    name: 'Kính tròn StudyBear', price: 59000, colorMaterials: ['Bear ink'],
    scale: 1, shareWithBlueFish: true,
    description: 'Kính tròn 3D căn chỉnh theo khuôn mặt StudyBear và BlueFish.'
  },
  'studybear-graduationcap': {
    sku: 'M3D-SB-GRAD-CAP', categoryId: 'mascot-headwear', category: 'accessory',
    name: 'Mũ tốt nghiệp StudyBear', price: 69000, colorMaterials: ['Backpack gold'],
    scale: 1, description: 'Mũ tốt nghiệp 3D vừa vặn với đầu StudyBear.'
  },
  'studybear-headphones': {
    sku: 'M3D-SB-HEADPHONES', categoryId: 'mascot-audio', category: 'accessory',
    name: 'Tai nghe StudyBear', price: 79000, colorMaterials: ['Backpack gold'],
    scale: 1, description: 'Tai nghe chụp tai 3D được căn chỉnh theo StudyBear.'
  },
  'studybear-shirt': {
    sku: 'M3D-SB-SHIRT', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Áo StudyBear', price: 79000, colorMaterials: ['Uniform white'],
    scale: 1, description: 'Áo 3D vừa vặn với StudyBear, giữ nguyên các chi tiết gốc.'
  },
  'studybear-shorts': {
    sku: 'M3D-SB-SHORTS', categoryId: 'mascot-outfits', category: 'outfit',
    name: 'Quần StudyBear', price: 69000, colorMaterials: ['Bear brown'],
    scale: 1, description: 'Quần 3D được căn chỉnh theo tỷ lệ cơ thể StudyBear.'
  },
  'bluefish-bow': {
    sku: 'M3D-BF-BOW', categoryId: 'mascot-headwear', category: 'accessory',
    name: 'Nơ BlueFish', price: 49000, colorMaterials: ['Bow fabric'],
    scale: 1, description: 'Nơ 3D đặt cạnh tai BlueFish, được tạo riêng theo hình dáng mascot.'
  },
  'bluefish-hat': {
    sku: 'M3D-BF-HAT', categoryId: 'mascot-headwear', category: 'accessory',
    name: 'Mũ bucket BlueFish', price: 79000, colorMaterials: ['Hat fabric'],
    scale: 1, description: 'Mũ bucket 3D được căn chỉnh theo đầu BlueFish.'
  }
};

function makeAccessoryProduct(character, accessory) {
  const details = productDetails[accessory.id];
  if (!details) throw new Error(`Chưa có thông tin sản phẩm cho ${accessory.id}.`);
  const sharedMascots = details.shareWithBlueFish ? [blueFishId] : [];
  const compatibleIds = [character.id, ...sharedMascots];
  const attachmentPoints = {
    [character.id]: accessory.anchor
      ? { anchor: accessory.anchor, offset: [0, 0.02, 0.03], scale: details.scale }
      : { group: accessory.node, scale: details.scale }
  };
  if (details.shareWithBlueFish) {
    attachmentPoints[blueFishId] = {
      anchor: accessory.id === 'studybear-glasses' ? 'ANCHOR_Face' : 'ANCHOR_Back',
      offset: accessory.id === 'studybear-glasses' ? [0, 0, 0.05] : [0, -0.02, -0.02],
      scale: accessory.id === 'studybear-glasses' ? 0.78 : 0.82
    };
  }

  const productId = details.sku;
  const availableColors = mascot3dColorOptions.map((color, index) => ({
    ...color,
    variant_id: `VAR-${productId}-${String(index + 1).padStart(2, '0')}`,
    price: details.price
  }));
  const image = `${previewRoot}${accessory.modelUrl.split('/').pop().replace(/\.glb$/i, '.svg')}`;

  return {
    id: productId,
    product_id: productId,
    sku: productId,
    variant_id: availableColors[0].variant_id,
    component_id: `CMP-${productId}`,
    name: details.name,
    category: details.category,
    category_id: details.categoryId,
    description: details.description,
    price: details.price,
    image,
    image_url: image,
    artwork_source: '3d-model',
    color: 'Màu gốc',
    default_color: 'native',
    available_colors: availableColors,
    color_material_names: details.colorMaterials,
    default_scale_3d: details.scale,
    size: 'Mascot Chibi Idol',
    stock: 24,
    stock_quantity: 24,
    rating: '5.0',
    reviews: 0,
    badge: 'Mô hình 3D',
    customizable: true,
    active: true,
    compatible_mascot_ids: compatibleIds,
    compatible_mascot_ids_3d: compatibleIds,
    model_url_3d: `${modelRoot}${accessory.modelUrl.split('/').pop()}`,
    model_group_3d: accessory.node,
    attachment_points_3d: attachmentPoints
  };
}

export const mascot3dAccessoryProducts = mascot3dCharacters.flatMap(character => (
  character.accessories.map(accessory => makeAccessoryProduct(character, accessory))
));

export const mascot3dAccessoryAssets = mascot3dAccessoryProducts.map(product => ({
  name: product.name,
  model_url_3d: product.model_url_3d,
  model_group_3d: product.model_group_3d,
  image_url: product.image_url,
  compatible_mascot_ids_3d: product.compatible_mascot_ids_3d,
  attachment_points_3d: product.attachment_points_3d,
  color_material_names: product.color_material_names
}));

const legacyProductModels = {
  ACC018: {
    model_group_3d: 'ACC_Glasses',
    model_url_3d: `${modelRoot}IDOLMATE_StudyBear_ACC_Glasses.glb`,
    compatible_mascot_ids_3d: [studyBearId],
    attachment_points_3d: {
      [studyBearId]: { group: 'ACC_Glasses', scale: 1 }
    }
  }
};

export function getAccessoryModel(product) {
  const productId = product?.product_id || product?.id;
  const modelGroup = product?.model_group_3d || product?.model_group;
  return legacyProductModels[productId] || (product?.model_url_3d && modelGroup
    ? {
      model_group_3d: modelGroup,
      model_url_3d: product.model_url_3d,
      compatible_mascot_ids_3d: product.compatible_mascot_ids_3d || [],
      attachment_points_3d: product.attachment_points_3d || {}
    }
    : null);
}

export function getAccessoryCompatibleMascots(product, characters = mascot3dCharacters) {
  const model = getAccessoryModel(product);
  if (!model) return [];
  return characters.filter(character => (
    (model.compatible_mascot_ids_3d.length
      ? model.compatible_mascot_ids_3d.includes(character.id)
      : character.availableAccessoryGroups.includes(model.model_group_3d))
    && Boolean(
      model.attachment_points_3d[character.id]
      || character.availableAccessoryGroups.includes(model.model_group_3d)
    )
  ));
}

export function getAccessoryModelGroup(product, mascotId) {
  const model = getAccessoryModel(product);
  if (!model) return null;
  if (mascotId && model.compatible_mascot_ids_3d.length
    && !model.compatible_mascot_ids_3d.includes(mascotId)) return null;
  return model.model_group_3d;
}

export function getAccessoryAttachment(product, mascotId) {
  const model = getAccessoryModel(product);
  if (!model || !model.compatible_mascot_ids_3d.includes(mascotId)) return null;
  return model.attachment_points_3d[mascotId]
    || { group: model.model_group_3d, scale: 1 };
}
