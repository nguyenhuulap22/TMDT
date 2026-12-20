const statuses = new Set(['ACTIVE', 'INACTIVE', 'HIDDEN']);
const maxMoney = 9999999999.99;
const maxStock = 2147483647;

function decimal(value, label, maximum = maxMoney) {
  if (value === '' || value === null || value === undefined) {
    throw new Error(`${label} không được để trống.`);
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > maximum) {
    throw new Error(`${label} không hợp lệ.`);
  }
  return amount.toFixed(2);
}

function stock(value, label) {
  if (value === '' || value === null || value === undefined) {
    throw new Error(`${label} không được để trống.`);
  }
  const quantity = Number(value);
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > maxStock) {
    throw new Error(`${label} không hợp lệ.`);
  }
  return quantity;
}

export function mapAdminFigure(figure) {
  const id = String(figure.id);
  return {
    id,
    backendId: id,
    name: figure.figureName,
    description: figure.description || '',
    image: figure.imageUrl || '',
    secret: Boolean(figure.isSecret),
    price: Number(figure.selectPrice),
    stock: figure.selectStock,
    status: figure.status,
    displayOrder: figure.displayOrder
  };
}

export function mapAdminSeries(series) {
  return {
    id: String(series.id),
    categoryId: series.categoryId ?? null,
    name: series.seriesName,
    slug: series.slug,
    subtitle: series.subtitle || '',
    description: series.description || '',
    boxImage: series.boxImageUrl || '',
    randomPrice: Number(series.randomPrice),
    fullSetPrice: Number(series.fullSetPrice),
    randomStock: series.randomStock,
    fullSetStock: series.fullSetStock,
    secretRate: Number(series.secretRate),
    status: series.status,
    active: series.status === 'ACTIVE',
    characters: [],
    initialFigureIds: []
  };
}

export function mapAdminSeriesDetail(series, figures) {
  const mappedFigures = figures.map(mapAdminFigure);
  return {
    ...mapAdminSeries(series),
    characters: mappedFigures,
    initialFigureIds: mappedFigures.map(figure => figure.backendId)
  };
}

export function adminSeriesPayload(collection) {
  const name = collection.name?.trim();
  const slug = collection.slug?.trim();
  if (!name) throw new Error('Vui lòng nhập tên bộ sưu tập.');
  if (!slug) throw new Error('Vui lòng nhập slug bộ sưu tập.');
  if (!statuses.has(collection.status)) throw new Error('Trạng thái bộ sưu tập không hợp lệ.');
  if (!Array.isArray(collection.characters)
    || collection.characters.length !== 7
    || collection.characters.filter(character => character.secret).length !== 1) {
    throw new Error('Mỗi bộ sưu tập cần có đúng 6 mascot thường và 1 Secret Edition.');
  }

  const figures = collection.characters.map((character, index) => adminFigurePayload(character, index));
  const regularPriceTotal = figures
    .filter(figure => !figure.isSecret)
    .reduce((total, figure) => total + Number(figure.selectPrice), 0);
  const fullSetPrice = decimal(collection.fullSetPrice, 'Giá Full Set');
  if (Number(fullSetPrice) >= regularPriceTotal) {
    throw new Error('Giá Full Set cần thấp hơn tổng giá của 6 mascot thường.');
  }

  return {
    ...(collection.categoryId !== undefined ? { categoryId: collection.categoryId } : {}),
    seriesName: name,
    slug,
    subtitle: collection.subtitle?.trim() || null,
    description: collection.description?.trim() || null,
    boxImageUrl: collection.boxImage?.trim() || null,
    randomPrice: decimal(collection.randomPrice, 'Giá Random Box'),
    fullSetPrice,
    randomStock: stock(collection.randomStock, 'Tồn kho Random Box'),
    fullSetStock: stock(collection.fullSetStock, 'Tồn kho Full Set'),
    secretRate: decimal(collection.secretRate, 'Tỷ lệ Secret', 100),
    status: collection.status
  };
}

export function adminFigurePayload(character, index) {
  const figureName = character.name?.trim();
  if (!figureName) throw new Error('Vui lòng nhập tên cho từng mascot.');
  return {
    figureName,
    description: character.description?.trim() || null,
    imageUrl: character.image?.trim() || null,
    isSecret: Boolean(character.secret),
    selectPrice: decimal(character.price, `Giá ${figureName}`),
    selectStock: stock(character.stock, `Tồn kho ${figureName}`),
    status: statuses.has(character.status) ? character.status : 'ACTIVE',
    displayOrder: stock(character.displayOrder ?? index, 'Thứ tự hiển thị')
  };
}
