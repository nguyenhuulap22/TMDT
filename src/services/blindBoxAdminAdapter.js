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
    price: figure.isSecret ? 0 : Number(figure.selectPrice),
    stock: figure.selectStock,
    physicalStock: figure.physicalStock ?? figure.selectStock,
    randomStock: figure.randomStock ?? 0,
    fullSetStock: figure.fullSetStock ?? 0,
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
    randomAvailableStock: series.randomAvailableStock ?? 0,
    fullSetStock: series.fullSetStock,
    fullSetEnabled: Boolean(series.fullSetEnabled),
    fullSetRequiresSecret: Boolean(series.fullSetRequiresSecret),
    fullSetAvailableStock: series.fullSetAvailableStock ?? 0,
    fullSetFigures: (series.fullSetFigures || []).map(figure => ({
      figureId: String(figure.figureId),
      requiredQuantity: figure.requiredQuantity,
      figureName: figure.figureName,
      imageUrl: figure.imageUrl,
      isSecret: Boolean(figure.isSecret)
    })),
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
  const fullSetPrice = decimal(collection.fullSetPrice, 'Giá Full Set');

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
    secretRate: decimal(collection.secretRate, 'Tỷ lệ Secret', 100),
    status: collection.status
  };
}

export function adminFigurePayload(character, index) {
  const figureName = character.name?.trim();
  if (!figureName) throw new Error('Vui lòng nhập tên cho từng mascot.');
  const isSecret = Boolean(character.secret);
  return {
    figureName,
    description: character.description?.trim() || null,
    imageUrl: character.image?.trim() || null,
    isSecret,
    selectPrice: isSecret ? '0.00' : decimal(character.price, `Giá ${figureName}`),
    selectStock: stock(character.stock, `Tồn kho ${figureName}`),
    status: statuses.has(character.status) ? character.status : 'ACTIVE',
    displayOrder: stock(character.displayOrder ?? index, 'Thứ tự hiển thị')
  };
}
