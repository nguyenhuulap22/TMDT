import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adminFigurePayload,
  adminSeriesPayload,
  mapAdminSeriesDetail
} from './blindBoxAdminAdapter.js';

const series = {
  id: '17',
  categoryId: '4',
  seriesName: 'Sweet Idols',
  slug: 'sweet-idols',
  subtitle: 'A new collection',
  description: 'Five mascots and one Secret',
  boxImageUrl: 'https://example.test/box.png',
  randomPrice: '129000.00',
  fullSetPrice: '699000.00',
  randomStock: 8,
  fullSetStock: 2,
  secretRate: '1.39',
  status: 'HIDDEN'
};

const figures = Array.from({ length: 6 }, (_, index) => ({
  id: String(index + 1),
  seriesId: '17',
  figureName: index === 5 ? 'Secret' : `Mascot ${index + 1}`,
  description: null,
  imageUrl: null,
  isSecret: index === 5,
  selectPrice: '159000.00',
  selectStock: 12,
  status: 'ACTIVE',
  displayOrder: index
}));

test('maps Backend series detail and its figures into the Admin editor shape', () => {
  const mapped = mapAdminSeriesDetail(series, figures);

  assert.equal(mapped.id, '17');
  assert.equal(mapped.status, 'HIDDEN');
  assert.equal(mapped.active, false);
  assert.deepEqual(mapped.initialFigureIds, figures.map(figure => figure.id));
  assert.equal(mapped.characters[0].backendId, figures[0].id);
  assert.equal(mapped.characters[5].secret, true);
  assert.equal(mapped.characters[5].price, 0);
});

test('serializes Admin edits using the Backend Series and Figure contract', () => {
  const collection = {
    ...mapAdminSeriesDetail(series, figures),
    characters: figures.map((figure, index) => ({
      ...mapAdminSeriesDetail(series, figures).characters[index],
      price: 159000,
      stock: 12
    }))
  };
  const seriesPayload = adminSeriesPayload(collection);
  const figurePayload = adminFigurePayload(collection.characters[0], 0);

  assert.equal(seriesPayload.seriesName, 'Sweet Idols');
  assert.equal(seriesPayload.categoryId, '4');
  assert.equal(seriesPayload.randomPrice, '129000.00');
  assert.equal(seriesPayload.status, 'HIDDEN');
  assert.equal(figurePayload.figureName, 'Mascot 1');
  assert.equal(figurePayload.selectPrice, '159000.00');
  assert.equal(figurePayload.selectStock, 12);
  assert.equal(Object.hasOwn(figurePayload, 'seriesId'), false);
});

test('Secret figures do not require or submit a retail price', () => {
  const secret = {
    ...mapAdminSeriesDetail(series, figures).characters[5],
    price: ''
  };
  const payload = adminFigurePayload(secret, 5);

  assert.equal(payload.isSecret, true);
  assert.equal(payload.selectPrice, '0.00');
  assert.equal(payload.selectStock, 12);
});

test('allows figure counts to follow inventory configuration and omits legacy Full Set stock', () => {
  const collection = {
    ...mapAdminSeriesDetail(series, figures),
    characters: figures.slice(0, 6).map((figure, index) => ({
      ...mapAdminSeriesDetail(series, figures).characters[index],
      price: 159000,
      stock: 12
    }))
  };

  const payload = adminSeriesPayload(collection);
  assert.equal(payload.secretRate, '1.39');
  assert.equal(Object.hasOwn(payload, 'fullSetStock'), false);
});
