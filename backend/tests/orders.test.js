import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';

const jwtSecret = 'orders-test-secret-long-enough-for-hs256';
const now = new Date();

function makeUser(userId, role = 'CUSTOMER') {
  return {
    userId: BigInt(userId),
    email: `user${userId}@example.test`,
    role,
    status: 'ACTIVE'
  };
}

function makeAddress(addressId, userId) {
  return {
    addressId: BigInt(addressId),
    userId: BigInt(userId),
    recipientName: `Recipient ${userId}`,
    phone: '0900000000',
    province: 'Hanoi',
    district: 'Ba Dinh',
    ward: 'Doi Can',
    streetAddress: '1 Example Street'
  };
}

function makeVariant({
  variantId = 101n,
  stockQuantity = 10,
  price = '100.00',
  status = 'ACTIVE',
  productId = 201n,
  categoryId = 301n,
  isAccessory = false
} = {}) {
  return {
    variantId,
    sku: `SKU-${variantId}`,
    variantName: 'Standard',
    price,
    stockQuantity,
    status,
    imageUrl: '/variant.png',
    product: {
      productId,
      productName: 'Mascot Product',
      description: 'Product description',
      price: '110.00',
      status: 'ACTIVE',
      isHidden: false,
      categoryId,
      category: { status: 'ACTIVE' },
      images: [{ imageUrl: '/product.png', isPrimary: true }],
      mascotAccessory: isAccessory ? { isActive: true } : null
    }
  };
}

function makeDesign(variant) {
  return {
    designId: 401n,
    userId: 1n,
    templateId: 501n,
    sizeId: 601n,
    templateNameSnapshot: 'Classic',
    templateVersionSnapshot: 2,
    designName: 'My mascot',
    dominantColor: '#112233',
    previewImageUrl: '/design.png',
    sizeCmSnapshot: 20,
    basePrice: '50.00',
    componentsPrice: '10.00',
    accessoriesPrice: '15.00',
    totalPrice: '75.00',
    status: 'DRAFT',
    components: [{
      componentId: 701n,
      componentType: 'BODY',
      componentNameSnapshot: 'Body',
      imageUrlSnapshot: '/body.png',
      selectedColor: '#112233',
      positionX: '0.00',
      positionY: '1.00',
      scale: '1.00',
      rotation: '0.00',
      layerOrder: 1,
      priceSnapshot: '10.00'
    }],
    items: [{
      designItemId: 801n,
      variantId: variant.variantId,
      itemNameSnapshot: 'Tiny hat',
      imageUrlSnapshot: '/hat.png',
      positionX: '2.00',
      positionY: '3.00',
      scale: '1.00',
      rotation: '0.00',
      layerOrder: 2,
      selectedColor: null,
      quantity: 1,
      unitPrice: '15.00',
      variant
    }]
  };
}

function makeSeries(overrides = {}) {
  return {
    seriesId: 901n,
    categoryId: 301n,
    seriesName: 'Mystery Box',
    description: 'Blind box',
    boxImageUrl: '/box.png',
    randomPrice: '25.00',
    fullSetPrice: '100.00',
    randomStock: 5,
    fullSetStock: 2,
    secretRate: '0.00',
    randomSecretRemainder: 0,
    physicalStock: 100,
    fullSetEnabled: true,
    fullSetRequiresSecret: false,
    status: 'ACTIVE',
    category: { status: 'ACTIVE' },
    ...overrides
  };
}

function makeFigure(overrides = {}) {
  const selectStock = overrides.selectStock ?? 4;
  return {
    figureId: 902n,
    seriesId: 901n,
    figureName: 'Secret Figure',
    description: 'Figure description',
    imageUrl: '/figure.png',
    isSecret: false,
    selectPrice: '30.00',
    selectStock,
    physicalStock: overrides.physicalStock ?? (selectStock + (overrides.randomStock ?? 2) + (overrides.fullSetStock ?? 2)),
    randomStock: overrides.randomStock ?? selectStock,
    fullSetStock: overrides.fullSetStock ?? selectStock,
    status: 'ACTIVE',
    ...overrides
  };
}

function makeCoupon(overrides = {}) {
  return {
    couponId: 1001n,
    couponCode: 'SAVE10',
    couponName: 'Ten off',
    discountType: 'fixed',
    discountValue: '10.00',
    minimumOrder: '0.00',
    maximumDiscount: null,
    scopeType: 'ALL',
    newCustomerOnly: false,
    usageLimit: 10,
    perCustomerLimit: 1,
    usedCount: 0,
    startDate: new Date('2026-01-01T00:00:00.000Z'),
    endDate: new Date('2030-01-01T00:00:00.000Z'),
    status: 'ACTIVE',
    categories: [],
    products: [],
    ...overrides
  };
}

function makeCartItem(cartItemId, cartId, type, quantity = 1) {
  return {
    cartItemId: BigInt(cartItemId),
    cartId: BigInt(cartId),
    variantId: type === 'product' ? 101n : null,
    designId: type === 'design' ? 401n : null,
    seriesId: type === 'blindbox' ? 901n : null,
    figureId: null,
    blindboxMode: type === 'blindbox' ? 'RANDOM' : null,
    itemNameSnapshot: 'Untrusted cart name',
    unitPrice: '0.01',
    quantity
  };
}

function matchesWhere(row, where = {}) {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'OR') return condition.some(item => matchesWhere(row, item));
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      return Object.entries(condition).every(([operator, value]) => {
        if (operator === 'gte') return row[key] >= value;
        if (operator === 'gt') return row[key] > value;
        if (operator === 'lte') return row[key] <= value;
        if (operator === 'lt') return row[key] < value;
        if (operator === 'not') return row[key] !== value;
        if (operator === 'contains') return String(row[key]).includes(value);
        return false;
      });
    }
    return row[key] === condition;
  });
}

function makeOrdersApp({
  users = [makeUser(1), makeUser(2), makeUser(3, 'ADMIN')],
  carts = [{ cartId: 11n, userId: 1n }],
  cartItems = [makeCartItem(1, 11, 'product')],
  addresses = [makeAddress(21, 1), makeAddress(22, 2)],
  variants = [makeVariant()],
  designs = [],
  series = [makeSeries()],
  figures = [makeFigure()],
  coupons = [],
  failShipmentCreate = false,
  onlineSimulationEnabled = true,
  bankTransferConfig = {
    bankName: 'Test Bank',
    accountName: 'IDOLMATE TEST',
    accountNumber: '0000000000',
    memoTemplate: 'IDOLMATE {orderCode}'
  }
} = {}) {
  const state = {
    users: users.map(user => ({ ...user })),
    carts: carts.map(cart => ({ ...cart })),
    cartItems: cartItems.map(item => ({ ...item })),
    addresses: addresses.map(address => ({ ...address })),
    variants: variants.map(variant => structuredClone(variant)),
    designs: designs.map(design => structuredClone(design)),
    series: series.map(item => structuredClone({
      ...item,
      fullSetRequiresSecret: item.fullSetRequiresSecret
        || (Number.parseFloat(item.secretRate) === 100)
    })),
    figures: figures.map(item => structuredClone(item)),
    figureStockDecrementOrder: [],
    coupons: coupons.map(coupon => structuredClone(coupon)),
    orders: [],
    orderItems: [],
    fullSets: [],
    fullSetFigures: [],
    randomAllocations: [],
    orderCoupons: [],
    payments: [],
    shipments: [],
    shipmentHistories: [],
    notifications: [],
    histories: [],
    nextOrderId: 1n,
    nextOrderItemId: 1n,
    nextFullSetId: 1n,
    nextFullSetFigureId: 1n,
    nextRandomAllocationId: 1n,
    nextPaymentId: 1n,
    nextShipmentId: 1n,
    nextShipmentHistoryId: 1n,
    nextHistoryId: 1n,
    nextOrderCouponId: 1n,
    nextNotificationId: 1n
  };
  let transactionTail = Promise.resolve();

  function loadOrder(orderId) {
    const order = state.orders.find(row => row.orderId === orderId);
    if (!order) return null;
    const shipment = state.shipments.find(item => item.orderId === orderId);
    return {
      ...order,
      items: state.orderItems
        .filter(item => item.orderId === orderId)
        .sort((a, b) => Number(a.orderItemId - b.orderItemId))
        .map(item => ({
          ...item,
          fullSets: state.fullSets
            .filter(fullSet => fullSet.orderItemId === item.orderItemId)
            .sort((a, b) => a.setNumber - b.setNumber)
            .map(fullSet => ({
              ...fullSet,
              figures: state.fullSetFigures
                .filter(figure => figure.orderItemFullSetId === fullSet.orderItemFullSetId)
                .sort((a, b) => a.position - b.position)
            })),
          randomAllocations: state.randomAllocations
            .filter(allocation => allocation.orderItemId === item.orderItemId)
            .sort((a, b) => a.position - b.position)
        })),
      coupon: state.orderCoupons.find(item => item.orderId === orderId) ?? null,
      payments: state.payments.filter(item => item.orderId === orderId),
      shipment: shipment ? {
        ...shipment,
        statusHistory: state.shipmentHistories
          .filter(history => history.shipmentId === shipment.shipmentId)
          .sort((left, right) => left.createdAt - right.createdAt)
      } : null,
      statusHistory: state.histories
        .filter(item => item.orderId === orderId)
        .sort((a, b) => a.createdAt - b.createdAt)
    };
  }

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return state.users.find(user => user.userId === where.userId) ?? null;
      }
    },
    notification: {
      async create({ data }) {
        const row = { notificationId: state.nextNotificationId++, ...data };
        state.notifications.push(row);
        return row;
      }
    },
    async $queryRaw() {
      return [];
    },
    async $transaction(callback) {
      const previous = transactionTail;
      let release;
      transactionTail = new Promise(resolve => { release = resolve; });
      await previous;
      const snapshot = structuredClone(state);
      try {
        return await callback(prismaClient);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      } finally {
        release();
      }
    },
    cart: {
      async upsert({ where, create, update }) {
        let cart = state.carts.find(item => item.userId === where.userId);
        if (!cart) {
          cart = { cartId: BigInt(state.carts.length + 11), ...create };
          state.carts.push(cart);
        } else {
          Object.assign(cart, update);
        }
        return cart;
      },
      async findUnique({ where, include }) {
        const cart = state.carts.find(item => (
          where.cartId !== undefined ? item.cartId === where.cartId : item.userId === where.userId
        ));
        if (!cart) return null;
        return {
          ...cart,
          ...(include?.items ? {
            items: state.cartItems
              .filter(item => item.cartId === cart.cartId)
              .sort((a, b) => Number(a.cartItemId - b.cartItemId))
          } : {})
        };
      }
    },
    cartItem: {
      async deleteMany({ where }) {
        const before = state.cartItems.length;
        state.cartItems = state.cartItems.filter(item => item.cartId !== where.cartId);
        return { count: before - state.cartItems.length };
      }
    },
    address: {
      async findFirst({ where }) {
        return state.addresses.find(address => matchesWhere(address, where)) ?? null;
      }
    },
    productVariant: {
      async findUnique({ where }) {
        return state.variants.find(item => item.variantId === where.variantId) ?? null;
      },
      async updateMany({ where, data }) {
        const variant = state.variants.find(item => matchesWhere(item, where));
        if (!variant) return { count: 0 };
        for (const [field, operation] of Object.entries(data)) {
          if (operation && typeof operation === 'object' && 'decrement' in operation) {
            variant[field] -= operation.decrement;
          } else if (operation && typeof operation === 'object' && 'increment' in operation) {
            variant[field] += operation.increment;
          } else {
            variant[field] = operation;
          }
        }
        return { count: 1 };
      }
    },
    mascotDesign: {
      async findUnique({ where }) {
        return state.designs.find(item => item.designId === where.designId) ?? null;
      }
    },
    blindboxSeries: {
      async findUnique({ where }) {
        return state.series.find(item => item.seriesId === where.seriesId) ?? null;
      },
      async updateMany({ where, data }) {
        const seriesRow = state.series.find(item => matchesWhere(item, where));
        if (!seriesRow) return { count: 0 };
        for (const [field, operation] of Object.entries(data)) {
          if (operation && typeof operation === 'object' && 'decrement' in operation) {
            seriesRow[field] -= operation.decrement;
          } else if (operation && typeof operation === 'object' && 'increment' in operation) {
            seriesRow[field] += operation.increment;
          } else {
            seriesRow[field] = operation;
          }
        }
        return { count: 1 };
      }
    },
    blindboxSeriesFullSetFigure: {
      async findMany({ where }) {
        const series = state.series.find(item => item.seriesId === where.seriesId);
        if (!series) return [];
        const activeRegular = state.figures.filter(figure => (
          figure.seriesId === series.seriesId
          && figure.status === 'ACTIVE'
          && !figure.isSecret
        ));
        const activeSecret = state.figures.filter(figure => (
          figure.seriesId === series.seriesId
          && figure.status === 'ACTIVE'
          && figure.isSecret
        ));
        const requiresSecret = series.fullSetRequiresSecret || Number.parseFloat(series.secretRate) === 100;
        const selected = requiresSecret
          ? [...activeRegular.slice(0, 4), ...(activeSecret.slice(0, 1))]
          : activeRegular.slice(0, 5);
        return selected.map(figure => ({
          seriesId: series.seriesId,
          figureId: figure.figureId,
          requiredQuantity: 1,
          figure
        }));
      }
    },
    blindboxFigure: {
      async findFirst({ where }) {
        return state.figures.find(item => matchesWhere(item, where)) ?? null;
      },
      async findMany({ where }) {
        return state.figures.filter(item => matchesWhere(item, where));
      },
      async updateMany({ where, data }) {
        const figure = state.figures.find(item => matchesWhere(item, where));
        if (!figure) return { count: 0 };
        for (const [field, operation] of Object.entries(data)) {
          if (operation && typeof operation === 'object' && 'decrement' in operation) {
            if (field === 'selectStock') state.figureStockDecrementOrder.push(figure.figureId);
            figure[field] -= operation.decrement;
          } else if (operation && typeof operation === 'object' && 'increment' in operation) {
            figure[field] += operation.increment;
          } else {
            figure[field] = operation;
          }
        }
        return { count: 1 };
      }
    },
    coupon: {
      async findUnique({ where }) {
        const coupon = state.coupons.find(item => (
          where.couponId !== undefined
            ? item.couponId === where.couponId
            : item.couponCode === where.couponCode
        ));
        return coupon ?? null;
      },
      async updateMany({ where, data }) {
        const coupon = state.coupons.find(item => matchesWhere(item, where));
        if (!coupon) return { count: 0 };
        for (const [field, operation] of Object.entries(data)) {
          if (operation && typeof operation === 'object' && 'increment' in operation) {
            coupon[field] += operation.increment;
          } else if (operation && typeof operation === 'object' && 'decrement' in operation) {
            coupon[field] -= operation.decrement;
          } else {
            coupon[field] = operation;
          }
        }
        return { count: 1 };
      }
    },
    order: {
      async findUnique({ where }) {
        if (where.orderId !== undefined) return loadOrder(where.orderId);
        return loadOrder(state.orders.find(item => (
          item.idempotencyKey === where.idempotencyKey
        ))?.orderId);
      },
      async findFirst({ where }) {
        const order = state.orders.find(item => matchesWhere(item, where));
        return order ? loadOrder(order.orderId) : null;
      },
      async create({ data }) {
        if (state.orders.some(item => item.idempotencyKey === data.idempotencyKey)) {
          const error = new Error('Duplicate idempotency key');
          error.code = 'P2002';
          throw error;
        }
        const order = { orderId: state.nextOrderId++, ...data };
        state.orders.push(order);
        return order;
      },
      async findMany({ where, skip, take, orderBy }) {
        const [sort] = orderBy;
        return state.orders
          .filter(order => matchesWhere(order, where))
          .sort((a, b) => {
            const result = a[Object.keys(sort)[0]] < b[Object.keys(sort)[0]] ? -1 : 1;
            return sort[Object.keys(sort)[0]] === 'asc' ? result : -result;
          })
          .slice(skip, skip + take)
          .map(order => loadOrder(order.orderId));
      },
      async count({ where }) {
        return state.orders.filter(order => matchesWhere(order, where)).length;
      },
      async update({ where, data }) {
        const order = state.orders.find(item => item.orderId === where.orderId);
        if (!order) throw new Error('Order missing');
        Object.assign(order, data);
        return order;
      }
    },
    orderItem: {
      async create({ data }) {
        const row = { orderItemId: state.nextOrderItemId++, ...data };
        state.orderItems.push(row);
        return row;
      },
      async count({ where }) {
        return state.orderItems.filter(item => matchesWhere(item, where)).length;
      }
    },
    orderItemFullSet: {
      async create({ data }) {
        const { figures, ...fullSetData } = data;
        const fullSet = {
          orderItemFullSetId: state.nextFullSetId++,
          ...fullSetData
        };
        state.fullSets.push(fullSet);
        for (const figureData of figures.create) {
          state.fullSetFigures.push({
            orderItemFullSetFigureId: state.nextFullSetFigureId++,
            orderItemFullSetId: fullSet.orderItemFullSetId,
            ...figureData
          });
        }
        return fullSet;
      }
    },
    orderItemRandomFigure: {
      async create({ data }) {
        const row = {
          orderItemRandomFigureId: state.nextRandomAllocationId++,
          ...data
        };
        state.randomAllocations.push(row);
        return row;
      }
    },
    orderCoupon: {
      async create({ data }) {
        const row = { orderCouponId: state.nextOrderCouponId++, ...data };
        state.orderCoupons.push(row);
        return row;
      },
      async findUnique({ where }) {
        return state.orderCoupons.find(item => item.orderId === where.orderId) ?? null;
      },
      async count({ where }) {
        return state.orderCoupons.filter(item => matchesWhere(item, where)).length;
      },
      async updateMany({ where, data }) {
        const row = state.orderCoupons.find(item => matchesWhere(item, where));
        if (!row) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      }
    },
    payment: {
      async create({ data }) {
        const row = { paymentId: state.nextPaymentId++, ...data };
        state.payments.push(row);
        return row;
      },
      async updateMany({ where, data }) {
        const payments = state.payments.filter(item => matchesWhere(item, where));
        for (const payment of payments) Object.assign(payment, data);
        return { count: payments.length };
      }
    },
    shipment: {
      async findUnique({ where, include }) {
        const shipment = state.shipments.find(item => (
          where.shipmentId !== undefined
            ? item.shipmentId === where.shipmentId
            : item.orderId === where.orderId
        ));
        if (!shipment) return null;
        if (include?.order) {
          return {
            ...shipment,
            order: state.orders.find(order => order.orderId === shipment.orderId)
          };
        }
        return shipment;
      },
      async create({ data }) {
        if (failShipmentCreate) throw new Error('Simulated shipment failure');
        const row = { shipmentId: state.nextShipmentId++, ...data };
        state.shipments.push(row);
        return row;
      },
      async update({ where, data }) {
        const shipment = state.shipments.find(item => item.shipmentId === where.shipmentId);
        if (!shipment) throw new Error('Shipment missing');
        Object.assign(shipment, data);
        return shipment;
      },
      async updateMany({ where, data }) {
        const shipment = state.shipments.find(item => item.orderId === where.orderId);
        if (!shipment) return { count: 0 };
        Object.assign(shipment, data);
        return { count: 1 };
      }
    },
    shipmentStatusHistory: {
      async create({ data }) {
        const row = {
          historyId: state.nextShipmentHistoryId++,
          ...data
        };
        state.shipmentHistories.push(row);
        return row;
      }
    },
    orderStatusHistory: {
      async create({ data }) {
        const row = { historyId: state.nextHistoryId++, ...data };
        state.histories.push(row);
        return row;
      }
    }
  };

  return {
    app: createApp({ prismaClient, jwtSecret, bankTransferConfig, onlineSimulationEnabled }),
    tokenFor: userId => jwt.sign({ sub: String(userId) }, jwtSecret, { expiresIn: '1h' }),
    state
  };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

function createPayload(overrides = {}) {
  return {
    addressId: '21',
    paymentMethod: 'COD',
    idempotencyKey: 'checkout-key-0001',
    ...overrides
  };
}

test('buy-now creates only the selected Random Blind Box and preserves the existing cart', async () => {
  const state = makeOrdersApp({
    cartItems: [makeCartItem(1, 11, 'product', 1)],
    series: [makeSeries({ randomStock: 3 })]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send({
      ...createPayload(),
      buyNowBlindBox: {
        seriesId: '901',
        blindboxMode: 'RANDOM',
        quantity: 1
      }
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.order.items.length, 1);
  assert.equal(response.body.order.items[0].blindboxMode, 'RANDOM');
  assert.equal(state.state.cartItems.length, 1);
  assert.equal(state.state.series[0].randomStock, 2);
});

test('buy-now validates and creates a Full Set without changing the existing cart', async () => {
  const figures = [
    ...Array.from({ length: 5 }, (_, index) => makeFigure({
      figureId: BigInt(902 + index),
      figureName: `Regular ${index + 1}`,
      selectStock: 5,
      randomStock: 5,
      fullSetStock: 5,
      physicalStock: 15
    })),
    makeFigure({
      figureId: 920n,
      figureName: 'Secret',
      isSecret: true,
      selectStock: 5,
      randomStock: 5,
      fullSetStock: 1,
      physicalStock: 11
    })
  ];
  const state = makeOrdersApp({
    cartItems: [makeCartItem(1, 11, 'product', 1)],
    series: [makeSeries({ fullSetEnabled: true, fullSetRequiresSecret: true })],
    figures
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send({
      ...createPayload(),
      buyNowBlindBox: {
        seriesId: '901',
        blindboxMode: 'FULL_SET',
        quantity: 1
      }
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.order.items.length, 1);
  assert.equal(response.body.order.items[0].blindboxMode, 'FULL_SET');
  assert.equal(response.body.order.items[0].fullSets.length, 1);
  assert.equal(state.state.cartItems.length, 1);
});

test('creates a mixed order from current database prices and clears cart only after success', async () => {
  const accessory = makeVariant({
    variantId: 102n,
    stockQuantity: 5,
    price: '15.00',
    productId: 202n,
    isAccessory: true
  });
  const state = makeOrdersApp({
    cartItems: [
      makeCartItem(1, 11, 'product', 2),
      makeCartItem(2, 11, 'design'),
      {
        ...makeCartItem(3, 11, 'blindbox'),
        blindboxMode: 'SELECT',
        figureId: 902n
      }
    ],
    variants: [makeVariant({ stockQuantity: 10 }), accessory],
    designs: [makeDesign(accessory)]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ paymentMethod: 'BANK_TRANSFER' }));

  assert.equal(response.status, 201);
  assert.equal(response.body.order.subtotal, '305.00');
  assert.equal(response.body.order.discountAmount, '0.00');
  assert.equal(response.body.order.shippingFee, '0.00');
  assert.equal(response.body.order.finalAmount, '305.00');
  assert.equal(response.body.order.paymentMethod, 'BANK_TRANSFER');
  assert.equal(response.body.order.paymentStatus, 'UNPAID');
  assert.equal(response.body.order.payments[0].status, 'PENDING');
  assert.equal(response.body.order.payments[0].paidAt, null);
  assert.equal(response.body.order.items.length, 3);
  assert.equal(response.body.order.items[0].name, 'Mascot Product');
  assert.equal(response.body.order.items[0].description, 'Product description');
  assert.equal(response.body.order.items[0].imageUrl, '/variant.png');
  assert.equal(response.body.order.items[0].unitPrice, '100.00');
  assert.equal(response.body.order.items[0].quantity, 2);
  assert.equal(response.body.order.items[1].description, 'Mascot 20 cm');
  assert.equal(response.body.order.items[1].designSnapshot.designName, 'My mascot');
  assert.equal(response.body.order.items[1].designSnapshot.size.sizeCm, 20);
  assert.equal(response.body.order.items[1].designSnapshot.pricing.totalPrice, '75.00');
  assert.equal(response.body.order.items[1].designSnapshot.items[0].sku, 'SKU-102');
  assert.equal(response.body.order.items[2].blindboxMode, 'SELECT');
  assert.equal(response.body.order.recipient.name, 'Recipient 1');
  assert.equal(response.body.order.recipient.address, '1 Example Street');
  assert.equal(response.body.order.recipient.province, 'Hanoi');
  assert.equal(state.state.notifications.length, 1);
  assert.equal(state.state.notifications[0].notificationType, 'ORDER');
  assert.equal(state.state.notifications[0].referenceId, BigInt(response.body.order.id));
  assert.equal(state.state.notifications[0].isRead, false);
  assert.equal(state.state.variants[0].stockQuantity, 8);
  assert.equal(state.state.variants[1].stockQuantity, 4);
  assert.equal(state.state.figures[0].selectStock, 3);
  assert.equal(state.state.cartItems.length, 0);
  assert.equal(state.state.payments.length, 1);
  assert.equal(state.state.payments[0].paymentStatus, 'PENDING');
  assert.equal(state.state.payments[0].paidAt, null);
  assert.equal(state.state.shipments.length, 1);
  assert.equal(state.state.shipmentHistories.length, 1);
  assert.equal(state.state.shipmentHistories[0].newStatus, 'PENDING');
  assert.equal(state.state.histories[0].newStatus, 'PENDING');

  state.state.variants[0].product.productName = 'Edited after order';
  state.state.addresses[0].recipientName = 'Edited recipient';
  const detail = await request(state.app)
    .get(`/api/v1/orders/${response.body.order.id}`)
    .set(auth(state.tokenFor(1)));
  assert.equal(detail.body.order.items[0].name, 'Mascot Product');
  assert.equal(detail.body.order.recipient.name, 'Recipient 1');
});

test('rejects BANK_TRANSFER checkout when payment instructions are not configured', async () => {
  const state = makeOrdersApp({ bankTransferConfig: {} });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ paymentMethod: 'BANK_TRANSFER' }));

  assert.equal(response.status, 503);
  assert.match(response.body.error, /not configured/i);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.equal(state.state.cartItems.length, 1);
});

test('supports RANDOM and FULL_SET blind box inventory and price snapshots', async () => {
  const regularFigures = Array.from({ length: 5 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    figureName: `Regular ${index + 1}`,
    selectStock: 1
  }));
  regularFigures.push(makeFigure({
    figureId: 920n,
    figureName: 'Secret',
    isSecret: true,
    selectStock: 2
  }));
  const state = makeOrdersApp({
    cartItems: [
      { ...makeCartItem(1, 11, 'blindbox'), blindboxMode: 'RANDOM' },
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures: regularFigures
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 201);
  assert.equal(response.body.order.subtotal, '125.00');
  assert.deepEqual(response.body.order.items.map(item => item.blindboxMode), ['RANDOM', 'FULL_SET']);
  assert.equal(state.state.series[0].randomStock, 4);
  assert.equal(state.state.series[0].fullSetStock, 2);
  assert.equal(response.body.order.items[1].fullSets.length, 1);
  assert.equal(response.body.order.items[1].fullSets[0].containsSecret, false);
  assert.equal(response.body.order.items[1].fullSets[0].secretRate, '0.00');
  assert.equal(response.body.order.items[1].fullSets[0].figures.length, 5);
  assert.deepEqual(
    response.body.order.items[1].fullSets[0].figures.map(figure => figure.position),
    [1, 2, 3, 4, 5]
  );
  assert.equal(response.body.order.items[0].figureId, null);
  assert.equal(Object.hasOwn(response.body.order.items[0], 'fullSets'), false);
  assert.ok(state.state.figures.slice(0, 5).every(figure => figure.selectStock === 0));
  assert.equal(state.state.figures[5].selectStock, 2);
});

test('allocates each configured Full Set independently with one Secret replacing a regular Figure', async () => {
  const figures = [
    makeFigure({ figureId: 902n, figureName: 'Secret A', isSecret: true, selectStock: 1 }),
    makeFigure({ figureId: 903n, figureName: 'Secret B', isSecret: true, selectStock: 1 }),
    ...Array.from({ length: 5 }, (_, index) => makeFigure({
      figureId: BigInt(910 + index),
      figureName: `Regular ${index + 1}`,
      selectStock: 2
    }))
  ];
  const state = makeOrdersApp({
    cartItems: [{
      ...makeCartItem(1, 11, 'blindbox', 2),
      blindboxMode: 'FULL_SET'
    }],
    series: [makeSeries({ secretRate: '100.00' })],
    figures
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 201);
  const fullSets = response.body.order.items[0].fullSets;
  assert.equal(fullSets.length, 2);
  assert.deepEqual(fullSets.map(fullSet => fullSet.setNumber), [1, 2]);
  for (const fullSet of fullSets) {
    assert.equal(fullSet.secretRate, '100.00');
    assert.equal(fullSet.containsSecret, true);
    assert.equal(fullSet.figures.length, 5);
    assert.equal(fullSet.figures.filter(figure => figure.isSecret).length, 1);
    assert.equal(fullSet.figures.filter(figure => !figure.isSecret).length, 4);
    assert.equal(new Set(fullSet.figures.map(figure => figure.figureId)).size, 5);
  }
  assert.equal(state.state.figures.reduce((sum, figure) => sum + figure.selectStock, 0), 2);
  assert.equal(state.state.series[0].fullSetStock, 2);
  const detail = await request(state.app)
    .get(`/api/v1/orders/${response.body.order.id}`)
    .set(auth(state.tokenFor(1)));
  assert.equal(detail.status, 200);
  assert.deepEqual(
    detail.body.order.items[0].fullSets.map(fullSet => fullSet.setNumber),
    [1, 2]
  );
});

test('rejects a Full Set when one configured regular Figure is out of stock', async () => {
  const state = makeOrdersApp({
    cartItems: [
      makeCartItem(1, 11, 'product'),
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures: [
      ...Array.from({ length: 5 }, (_, index) => makeFigure({
        figureId: BigInt(902 + index),
        selectStock: index === 4 ? 0 : 1
      })),
      makeFigure({ figureId: 907n, status: 'INACTIVE', selectStock: 8 })
    ]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 409);
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.ok(state.state.figures.slice(0, 4).every(figure => figure.selectStock === 1));
  assert.equal(state.state.figures[4].selectStock, 0);
  assert.equal(state.state.figures[5].selectStock, 8);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.orderItems.length, 0);
  assert.equal(state.state.fullSets.length, 0);
  assert.equal(state.state.cartItems.length, 2);
});

test('rejects a Secret roll when no active Secret is in stock and rolls back', async () => {
  const state = makeOrdersApp({
    cartItems: [{ ...makeCartItem(1, 11, 'blindbox'), blindboxMode: 'FULL_SET' }],
    series: [makeSeries({ secretRate: '100.00' })],
    figures: [
      ...Array.from({ length: 5 }, (_, index) => makeFigure({
        figureId: BigInt(902 + index),
        selectStock: 1
      })),
      makeFigure({ figureId: 907n, isSecret: true, status: 'INACTIVE', selectStock: 3 })
    ]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 409);
  assert.match(response.body.error, /Secret figures/i);
  assert.ok(state.state.figures.slice(0, 5).every(figure => figure.selectStock === 1));
  assert.equal(state.state.figures[5].selectStock, 3);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.cartItems.length, 1);
});

test('checkout rejects a Secret submitted as an individual Select Box', async () => {
  const secret = makeFigure({
    figureId: 902n,
    isSecret: true,
    selectStock: 5
  });
  const state = makeOrdersApp({
    cartItems: [{
      ...makeCartItem(1, 11, 'blindbox'),
      blindboxMode: 'SELECT',
      figureId: secret.figureId
    }],
    figures: [secret]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 409);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.figures[0].selectStock, 5);
  assert.equal(state.state.cartItems.length, 1);
});

test('uses Select and Full Set from the same Figure stock and rolls back an unavailable allocation', async () => {
  const figures = Array.from({ length: 5 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    selectStock: 1
  }));
  const state = makeOrdersApp({
    cartItems: [
      {
        ...makeCartItem(1, 11, 'blindbox'),
        blindboxMode: 'SELECT',
        figureId: figures[0].figureId
      },
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 409);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 1));
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.cartItems.length, 2);
});

test('reserves Select and Full Set Figure stock in a stable ID order', async () => {
  const figures = Array.from({ length: 5 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    selectStock: index === 4 ? 2 : 1
  }));
  const state = makeOrdersApp({
    cartItems: [
      {
        ...makeCartItem(1, 11, 'blindbox'),
        blindboxMode: 'SELECT',
        figureId: figures[4].figureId
      },
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 201);
  assert.deepEqual(
    state.state.figureStockDecrementOrder,
    [...state.state.figureStockDecrementOrder].sort((left, right) => (
      left < right ? -1 : left > right ? 1 : 0
    ))
  );
  assert.equal(state.state.figureStockDecrementOrder.length, 5);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 0));
});

test('prevents competing Full Set checkouts from overselling shared Figure stock', async () => {
  const figures = Array.from({ length: 5 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    selectStock: 1
  }));
  const state = makeOrdersApp({
    carts: [
      { cartId: 11n, userId: 1n },
      { cartId: 12n, userId: 2n }
    ],
    cartItems: [
      { ...makeCartItem(1, 11, 'blindbox'), blindboxMode: 'FULL_SET' },
      { ...makeCartItem(2, 12, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures
  });
  const [first, second] = await Promise.all([
    request(state.app).post('/api/v1/orders')
      .set(auth(state.tokenFor(1)))
      .send(createPayload({ idempotencyKey: 'full-set-customer-1' })),
    request(state.app).post('/api/v1/orders')
      .set(auth(state.tokenFor(2)))
      .send(createPayload({ addressId: '22', idempotencyKey: 'full-set-customer-2' }))
  ]);

  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  assert.equal(state.state.orders.length, 1);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 0));
});

test('restores allocated Figure stock when a Full Set order is cancelled', async () => {
  const figures = Array.from({ length: 5 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    selectStock: 2
  }));
  const state = makeOrdersApp({
    cartItems: [{ ...makeCartItem(1, 11, 'blindbox'), blindboxMode: 'FULL_SET' }],
    figures
  });
  const created = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());
  const cancelled = await request(state.app)
    .post(`/api/v1/orders/${created.body.order.id}/cancel`)
    .set(auth(state.tokenFor(1)))
    .send({ reason: 'Changed my mind' });

  assert.equal(created.status, 201);
  assert.equal(cancelled.status, 200);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 2));
  assert.equal(state.state.series[0].fullSetStock, 2);

  const repeatedCancel = await request(state.app)
    .post(`/api/v1/orders/${created.body.order.id}/cancel`)
    .set(auth(state.tokenFor(1)))
    .send({ reason: 'Retry' });
  assert.equal(repeatedCancel.status, 409);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 2));
});

test('cancels a legacy Full Set order without allocations using its old Full Set stock', async () => {
  const state = makeOrdersApp({
    cartItems: [{ ...makeCartItem(1, 11, 'blindbox'), blindboxMode: 'FULL_SET' }],
    figures: Array.from({ length: 6 }, (_, index) => makeFigure({
      figureId: BigInt(902 + index),
      selectStock: 2
    }))
  });
  const created = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1))).send(createPayload());
  state.state.fullSets = [];
  state.state.fullSetFigures = [];
  state.state.figures.forEach(figure => { figure.selectStock += 1; });
  state.state.series[0].fullSetStock -= 1;

  const cancelled = await request(state.app)
    .post(`/api/v1/orders/${created.body.order.id}/cancel`)
    .set(auth(state.tokenFor(1)))
    .send({ reason: 'Legacy inventory path' });

  assert.equal(cancelled.status, 200);
  assert.equal(state.state.series[0].fullSetStock, 2);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 2));
});

test('recalculates coupon discount from server prices and records usage atomically', async () => {
  const state = makeOrdersApp({
    coupons: [makeCoupon({ discountType: 'percent', discountValue: '10.00' })]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ couponCode: 'save10' }));

  assert.equal(response.status, 201);
  assert.equal(response.body.order.subtotal, '100.00');
  assert.equal(response.body.order.discountAmount, '10.00');
  assert.equal(response.body.order.finalAmount, '90.00');
  assert.equal(response.body.order.coupon.code, 'SAVE10');
  assert.equal(state.state.coupons[0].usedCount, 1);
  assert.equal(state.state.orderCoupons.length, 1);
});

test('applies product-scoped coupons only to eligible database products', async () => {
  const state = makeOrdersApp({
    coupons: [makeCoupon({
      discountType: 'percent',
      discountValue: '20.00',
      scopeType: 'PRODUCT',
      products: [{ productId: 201n }]
    })]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ couponCode: 'SAVE10' }));

  assert.equal(response.status, 201);
  assert.equal(response.body.order.discountAmount, '20.00');
  assert.equal(response.body.order.finalAmount, '80.00');
});

test('rejects invalid or exhausted coupons without consuming cart or stock', async () => {
  const state = makeOrdersApp({
    coupons: [makeCoupon({ usageLimit: 1, usedCount: 1 })]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ couponCode: 'SAVE10' }));

  assert.equal(response.status, 409);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.cartItems.length, 1);
  assert.equal(state.state.variants[0].stockQuantity, 10);
});

test('rejects an address owned by another user', async () => {
  const state = makeOrdersApp();
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ addressId: '22' }));

  assert.equal(response.status, 404);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.cartItems.length, 1);
  assert.equal(state.state.variants[0].stockQuantity, 10);
});

test('revalidates product, design ownership and blind box status at checkout', async () => {
  const inactiveProduct = makeOrdersApp({
    variants: [makeVariant({ status: 'INACTIVE' })]
  });
  const productResult = await request(inactiveProduct.app)
    .post('/api/v1/orders').set(auth(inactiveProduct.tokenFor(1))).send(createPayload());

  const otherOwnerDesign = makeOrdersApp({
    users: [makeUser(1), makeUser(2)],
    carts: [{ cartId: 11n, userId: 2n }],
    cartItems: [{ ...makeCartItem(1, 11, 'design'), cartId: 11n }],
    addresses: [makeAddress(22, 2)],
    designs: [{ ...makeDesign(makeVariant({ variantId: 102n, isAccessory: true })), userId: 1n }]
  });
  const designResult = await request(otherOwnerDesign.app)
    .post('/api/v1/orders')
    .set(auth(otherOwnerDesign.tokenFor(2)))
    .send(createPayload({ addressId: '22', idempotencyKey: 'other-user-key' }));

  const inactiveSeries = makeOrdersApp({
    cartItems: [makeCartItem(1, 11, 'blindbox')],
    series: [{ ...makeSeries(), status: 'INACTIVE' }]
  });
  const blindboxResult = await request(inactiveSeries.app)
    .post('/api/v1/orders').set(auth(inactiveSeries.tokenFor(1))).send(createPayload());

  assert.equal(productResult.status, 409);
  assert.equal(designResult.status, 404);
  assert.equal(blindboxResult.status, 409);
  assert.equal(inactiveProduct.state.cartItems.length, 1);
  assert.equal(otherOwnerDesign.state.cartItems.length, 1);
  assert.equal(inactiveSeries.state.cartItems.length, 1);
});

test('rejects unavailable stock and rolls back earlier inventory deductions', async () => {
  const state = makeOrdersApp({
    cartItems: [
      makeCartItem(1, 11, 'product', 1),
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'SELECT', figureId: 902n, quantity: 9 }
    ],
    variants: [makeVariant({ stockQuantity: 3 })]
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload());

  assert.equal(response.status, 409);
  assert.equal(state.state.variants[0].stockQuantity, 3);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.cartItems.length, 2);
});

test('serializes competing orders so inventory cannot be oversold', async () => {
  const state = makeOrdersApp({
    users: [makeUser(1), makeUser(2)],
    carts: [{ cartId: 11n, userId: 1n }, { cartId: 12n, userId: 2n }],
    cartItems: [
      makeCartItem(1, 11, 'product'),
      { ...makeCartItem(2, 12, 'product'), cartItemId: 2n }
    ],
    addresses: [makeAddress(21, 1), makeAddress(22, 2)],
    variants: [makeVariant({ stockQuantity: 1 })]
  });
  const [first, second] = await Promise.all([
    request(state.app).post('/api/v1/orders').set(auth(state.tokenFor(1)))
      .send(createPayload({ idempotencyKey: 'customer-one-key' })),
    request(state.app).post('/api/v1/orders').set(auth(state.tokenFor(2)))
      .send(createPayload({ addressId: '22', idempotencyKey: 'customer-two-key' }))
  ]);

  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  assert.equal(state.state.variants[0].stockQuantity, 0);
  assert.equal(state.state.orders.length, 1);
});

test('returns the original order when the same idempotency key is retried', async () => {
  const state = makeOrdersApp();
  const headers = auth(state.tokenFor(1));
  const payload = createPayload();
  const first = await request(state.app).post('/api/v1/orders').set(headers).send(payload);
  const retry = await request(state.app).post('/api/v1/orders').set(headers).send(payload);

  assert.equal(first.status, 201);
  assert.equal(retry.status, 200);
  assert.equal(retry.body.idempotentReplay, true);
  assert.equal(retry.body.order.id, first.body.order.id);
  assert.equal(state.state.orders.length, 1);
  assert.equal(state.state.notifications.length, 1);
});

test('creates an IDOLMATE Pay order and does not reserve stock again on idempotent retry', async () => {
  const state = makeOrdersApp();
  const headers = auth(state.tokenFor(1));
  const payload = createPayload({
    paymentMethod: 'ONLINE',
    idempotencyKey: 'online-checkout-key'
  });
  const first = await request(state.app).post('/api/v1/orders').set(headers).send(payload);
  const retry = await request(state.app).post('/api/v1/orders').set(headers).send(payload);

  assert.equal(first.status, 201);
  assert.equal(first.body.order.paymentMethod, 'ONLINE');
  assert.equal(first.body.order.payments[0].provider, 'IDOLMATE_QR_LOCAL');
  assert.equal(retry.status, 200);
  assert.equal(retry.body.order.id, first.body.order.id);
  assert.equal(state.state.orders.length, 1);
  assert.equal(state.state.payments.length, 1);
  assert.equal(state.state.variants[0].stockQuantity, 9);
  assert.equal(state.state.notifications.length, 1);
});

test('rolls back stock, order, coupon usage and cart when a later transaction step fails', async () => {
  const figures = Array.from({ length: 6 }, (_, index) => makeFigure({
    figureId: BigInt(902 + index),
    selectStock: 2
  }));
  const state = makeOrdersApp({
    cartItems: [
      makeCartItem(1, 11, 'product'),
      { ...makeCartItem(2, 11, 'blindbox'), blindboxMode: 'FULL_SET' }
    ],
    figures,
    coupons: [makeCoupon()],
    failShipmentCreate: true
  });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ couponCode: 'SAVE10' }));

  assert.equal(response.status, 500);
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.ok(state.state.figures.every(figure => figure.selectStock === 2));
  assert.equal(state.state.coupons[0].usedCount, 0);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.orderItems.length, 0);
  assert.equal(state.state.fullSets.length, 0);
  assert.equal(state.state.fullSetFigures.length, 0);
  assert.equal(state.state.cartItems.length, 2);
});

test('lists and reads only the authenticated customer orders', async () => {
  const state = makeOrdersApp();
  const first = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1))).send(createPayload());
  const ownerList = await request(state.app).get('/api/v1/orders?page=1&limit=1')
    .set(auth(state.tokenFor(1)));
  const ownerDetail = await request(state.app).get(`/api/v1/orders/${first.body.order.id}`)
    .set(auth(state.tokenFor(1)));
  const list = await request(state.app).get('/api/v1/orders?page=1&limit=1')
    .set(auth(state.tokenFor(2)));
  const detail = await request(state.app).get(`/api/v1/orders/${first.body.order.id}`)
    .set(auth(state.tokenFor(2)));

  assert.equal(ownerList.body.total, 1);
  assert.equal(ownerDetail.status, 200);
  assert.equal(list.status, 200);
  assert.equal(list.body.total, 0);
  assert.equal(detail.status, 404);
});

test('cancels eligible orders, closes pending payment and restores reserved inventory', async () => {
  const accessory = makeVariant({
    variantId: 102n,
    stockQuantity: 5,
    price: '15.00',
    productId: 202n,
    isAccessory: true
  });
  const state = makeOrdersApp({
    cartItems: [
      makeCartItem(1, 11, 'product'),
      makeCartItem(2, 11, 'design'),
      { ...makeCartItem(3, 11, 'blindbox'), blindboxMode: 'SELECT', figureId: 902n },
      { ...makeCartItem(4, 11, 'blindbox'), blindboxMode: 'RANDOM' }
    ],
    variants: [makeVariant(), accessory],
    designs: [makeDesign(accessory)],
    coupons: [makeCoupon()]
  });
  const created = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ couponCode: 'SAVE10', paymentMethod: 'BANK_TRANSFER' }));
  const cancelled = await request(state.app)
    .post(`/api/v1/orders/${created.body.order.id}/cancel`)
    .set(auth(state.tokenFor(1)))
    .send({ reason: 'Changed my mind' });

  assert.equal(created.status, 201);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.order.status, 'CANCELLED');
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.equal(state.state.variants[1].stockQuantity, 5);
  assert.equal(state.state.figures[0].selectStock, 4);
  assert.equal(state.state.series[0].randomStock, 5);
  assert.equal(state.state.coupons[0].usedCount, 0);
  assert.equal(state.state.orderCoupons[0].isRestored, true);
  assert.equal(state.state.payments[0].paymentStatus, 'CANCELLED');
  assert.equal(state.state.histories.at(-1).newStatus, 'CANCELLED');
});

test('rejects cancellation after shipping and invalid status transitions', async () => {
  const state = makeOrdersApp();
  const created = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1))).send(createPayload());
  const admin = auth(state.tokenFor(3));
  for (const status of ['CONFIRMED', 'PROCESSING']) {
    const transition = await request(state.app)
      .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
      .set(admin).send({ status });
    assert.equal(transition.status, 200);
  }
  const prepared = await request(state.app)
    .post(`/api/v1/shipments/admin/orders/${created.body.order.id}`)
    .set(admin)
    .send({
      shippingProvider: 'Demo Carrier',
      trackingCode: 'TRACK-CANCEL-CHECK',
      shippingMethod: 'STANDARD'
    });
  assert.equal(prepared.status, 201);
  const shipping = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(admin).send({ status: 'SHIPPING' });
  assert.equal(shipping.status, 200);
  const cancelled = await request(state.app)
    .post(`/api/v1/orders/${created.body.order.id}/cancel`)
    .set(auth(state.tokenFor(1))).send({});
  const invalidTransition = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(admin).send({ status: 'PROCESSING' });

  assert.equal(cancelled.status, 409);
  assert.equal(invalidTransition.status, 409);
  assert.equal(state.state.variants[0].stockQuantity, 9);
});

test('requires BANK_TRANSFER orders to be paid before PROCESSING', async () => {
  const state = makeOrdersApp();
  const customer = auth(state.tokenFor(1));
  const created = await request(state.app).post('/api/v1/orders')
    .set(customer)
    .send(createPayload({ paymentMethod: 'BANK_TRANSFER' }));
  const admin = auth(state.tokenFor(3));
  const confirmed = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(admin).send({ status: 'CONFIRMED' });
  const processing = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(admin).send({ status: 'PROCESSING' });

  assert.equal(confirmed.status, 200);
  assert.equal(processing.status, 409);
  assert.match(processing.body.error, /must be paid/i);
  assert.equal(state.state.orders[0].orderStatus, 'CONFIRMED');
  assert.equal(state.state.orders[0].paymentStatus, 'UNPAID');
});

test('ADMIN can advance valid statuses and customer cannot access ADMIN endpoints', async () => {
  const state = makeOrdersApp();
  const created = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1))).send(createPayload());
  const customerAdminList = await request(state.app).get('/api/v1/orders/admin')
    .set(auth(state.tokenFor(1)));
  const customerStatusUpdate = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(auth(state.tokenFor(1)))
    .send({ status: 'CONFIRMED' });
  const admin = auth(state.tokenFor(3));
  const adminList = await request(state.app)
    .get('/api/v1/orders/admin?q=Recipient%201&status=PENDING&paymentMethod=COD&page=1&limit=1')
    .set(admin);
  const adminDetail = await request(state.app)
    .get(`/api/v1/orders/admin/${created.body.order.id}`).set(admin);
  let current;
  for (const status of ['CONFIRMED', 'PROCESSING']) {
    current = await request(state.app)
      .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
      .set(admin).send({ status });
    assert.equal(current.status, 200);
  }
  const preparedShipment = await request(state.app)
    .post(`/api/v1/shipments/admin/orders/${created.body.order.id}`)
    .set(admin)
    .send({
      shippingProvider: 'Demo Carrier',
      trackingCode: 'TRACK-ORDER-1',
      shippingMethod: 'STANDARD'
    });
  assert.equal(preparedShipment.status, 201);
  for (const status of ['SHIPPING', 'DELIVERED']) {
    current = await request(state.app)
      .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
      .set(admin).send({ status });
    assert.equal(current.status, 200);
  }
  assert.equal(customerAdminList.status, 403);
  assert.equal(customerStatusUpdate.status, 403);
  assert.equal(adminList.status, 200);
  assert.equal(adminList.body.total, 1);
  assert.equal(adminList.body.page, 1);
  assert.equal(adminList.body.pageSize, 1);
  assert.equal(adminDetail.status, 200);
  assert.equal(current.body.order.status, 'DELIVERED');
  assert.equal(current.body.order.shipment.status, 'DELIVERED');
  assert.deepEqual(state.state.histories.map(item => item.newStatus), [
    'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPING', 'DELIVERED'
  ]);
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'ORDER').length,
    5
  );
  assert.equal(
    state.state.notifications.filter(item => item.notificationType === 'SHIPMENT').length,
    3
  );
  assert.deepEqual(
    state.state.shipmentHistories.map(item => item.newStatus),
    ['PENDING', 'PREPARING', 'SHIPPING', 'DELIVERED']
  );
});

test('ADMIN can cancel an unpaid eligible order and restore its reserved stock', async () => {
  const state = makeOrdersApp();
  const created = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1))).send(createPayload());
  const cancelled = await request(state.app)
    .patch(`/api/v1/orders/admin/${created.body.order.id}/status`)
    .set(auth(state.tokenFor(3)))
    .send({ status: 'CANCELLED', note: 'Customer request' });

  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.order.status, 'CANCELLED');
  assert.equal(cancelled.body.order.cancelReason, 'Customer request');
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.equal(state.state.histories.at(-1).newStatus, 'CANCELLED');
  assert.equal(state.state.shipmentHistories.at(-1).oldStatus, 'PENDING');
  assert.equal(state.state.shipmentHistories.at(-1).newStatus, 'CANCELLED');
});

test('requires authentication and validates order payloads and payment methods', async () => {
  const state = makeOrdersApp();
  const noToken = await request(state.app).get('/api/v1/orders');
  const badPayment = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ paymentMethod: 'CRYPTO' }));
  const online = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ paymentMethod: 'ONLINE' }));
  const badIdempotencyKey = await request(state.app).post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ idempotencyKey: 'short' }));

  assert.equal(noToken.status, 401);
  assert.equal(badPayment.status, 400);
  assert.equal(online.status, 201);
  assert.equal(badIdempotencyKey.status, 400);
  assert.equal(state.state.orders.length, 1);
});

test('rejects IDOLMATE Pay order creation when local online payments are disabled', async () => {
  const state = makeOrdersApp({ onlineSimulationEnabled: false });
  const response = await request(state.app)
    .post('/api/v1/orders')
    .set(auth(state.tokenFor(1)))
    .send(createPayload({ paymentMethod: 'ONLINE' }));

  assert.equal(response.status, 503);
  assert.equal(state.state.orders.length, 0);
  assert.equal(state.state.variants[0].stockQuantity, 10);
  assert.equal(state.state.cartItems.length, 1);
});
