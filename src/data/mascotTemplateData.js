export const mascotLayerTypes = [
  'body',
  'ears',
  'color',
  'eyes',
  'mouth',
  'hair',
  'outfit',
  'accessory'
];

const makePlaceholderLayer = (componentType, optionId, assetPath, layerOrder) => ({
  id: `mochi-${componentType}-${optionId}`,
  template_id: 'mochi',
  component_type: componentType,
  option_id: optionId,
  asset_url: `/mascots/mochi/${assetPath}`,
  position_x: 0,
  position_y: 0,
  width: 250,
  height: 300,
  rotation: 0,
  scale: 1,
  layer_order: layerOrder,
  active: true,
  is_placeholder: true
});

const makePlaceholderOptions = (componentType, optionIds, folder, firstLayerOrder) =>
  optionIds.map((optionId, index) => makePlaceholderLayer(
    componentType,
    optionId,
    `${folder}/${optionId}.png`,
    firstLayerOrder + index
  ));

function validateAssetUrl(assetUrl, label) {
  if (typeof assetUrl !== 'string' || !assetUrl.trim()
    || /^(data|blob):/i.test(assetUrl)) {
    throw new Error(`${label} phải là đường dẫn asset ổn định, không phải dữ liệu ảnh nhúng.`);
  }
  try {
    const url = new URL(assetUrl, 'https://mascot-assets.invalid');
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
  } catch {
    throw new Error(`${label} không phải URL hợp lệ.`);
  }
}

export const mochiPngTemplateExample = {
  id: 'mochi',
  name: 'Mochi',
  code: 'MOCHI',
  thumbnail: '/mascots/mochi/thumbnail.png',
  base_price: 0,
  active: false,
  status: 'draft',
  renderer: 'png',
  is_placeholder: true,
  coordinate_system: 'top-left',
  canvas_width: 250,
  canvas_height: 300,
  default_options: {
    body: 'mochi-body-v1',
    ears: 'ears0',
    color: 'color0',
    eyes: 'eyes0',
    mouth: 'mouth0',
    hair: 'hair0',
    outfit: 'outfit0',
    accessory: 'acc0'
  },
  layers: [
    makePlaceholderLayer('body', 'mochi-body-v1', 'body/mochi-body-v1.png', 10),
    ...makePlaceholderOptions('ears', ['ears0', 'ears1'], 'ears', 20),
    ...makePlaceholderOptions('color', ['color0', 'color1', 'color2'], 'colors', 30),
    ...makePlaceholderOptions('eyes', ['eyes0', 'eyes1', 'eyes2', 'eyes3', 'eyes4'], 'eyes', 40),
    ...makePlaceholderOptions('mouth', ['mouth0', 'mouth1', 'mouth2', 'mouth3'], 'mouths', 50),
    ...makePlaceholderOptions('hair', ['hair0', 'hair1'], 'hair', 60),
    ...makePlaceholderOptions('outfit', ['outfit0', 'outfit1'], 'outfits', 70),
    ...makePlaceholderOptions('accessory', ['acc0', 'acc1'], 'accessories', 80)
  ]
};

export function validateMascotTemplate(template) {
  if (!template || typeof template !== 'object') {
    throw new Error('Dữ liệu mẫu mascot không hợp lệ.');
  }
  for (const field of ['id', 'name', 'code']) {
    if (typeof template[field] !== 'string' || !template[field].trim()) {
      throw new Error(`Mẫu mascot cần có ${field}.`);
    }
  }
  if (!Number.isFinite(Number(template.canvas_width)) || Number(template.canvas_width) <= 0
    || !Number.isFinite(Number(template.canvas_height)) || Number(template.canvas_height) <= 0) {
    throw new Error('Kích thước canvas của mẫu mascot không hợp lệ.');
  }
  if (!Number.isFinite(Number(template.base_price)) || Number(template.base_price) < 0) {
    throw new Error('Giá cơ bản của mẫu mascot không hợp lệ.');
  }
  if (template.thumbnail) validateAssetUrl(template.thumbnail, 'Ảnh đại diện');
  if (!Array.isArray(template.layers)) {
    throw new Error('Mẫu mascot cần có danh sách layer.');
  }

  for (const layer of template.layers) {
    if (!layer || layer.template_id !== template.id || !mascotLayerTypes.includes(layer.component_type)) {
      throw new Error('Layer không thuộc mẫu mascot hoặc có loại component không hợp lệ.');
    }
    validateAssetUrl(layer.asset_url, 'Layer');
    for (const field of ['position_x', 'position_y', 'width', 'height', 'rotation', 'scale', 'layer_order']) {
      if (!Number.isFinite(Number(layer[field]))) {
        throw new Error(`Giá trị ${field} của layer không hợp lệ.`);
      }
    }
    if (Number(layer.width) <= 0 || Number(layer.height) <= 0 || Number(layer.scale) <= 0) {
      throw new Error('Chiều rộng, chiều cao và tỷ lệ layer phải lớn hơn 0.');
    }
  }
  if (!template.layers.some(layer => layer.component_type === 'body')) {
    throw new Error('Mẫu mascot cần có ít nhất một layer body.');
  }
  return template;
}
