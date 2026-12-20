import { Prisma } from '@prisma/client';
import { HttpError } from '../utils/http-error.js';

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPING',
  'DELIVERED',
  'CANCELLED'
];

function vietnamCalendarDate(date) {
  return new Date(date.getTime() + VIETNAM_OFFSET_MS);
}

function calendarDateToUtc(date) {
  return new Date(date.getTime() - VIETNAM_OFFSET_MS);
}

function dateKey(date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0')
  ].join('-');
}

function monthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

export function getVietnamDayStart(now) {
  const local = vietnamCalendarDate(now);
  return calendarDateToUtc(new Date(Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate()
  )));
}

export function getVietnamMonthStart(now) {
  const local = vietnamCalendarDate(now);
  return calendarDateToUtc(new Date(Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    1
  )));
}

export function getVietnamTrendWindow(groupBy, periods, now) {
  const local = vietnamCalendarDate(now);
  let localStart;

  if (groupBy === 'day') {
    localStart = new Date(Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() - periods + 1
    ));
  } else if (groupBy === 'week') {
    const daysSinceMonday = (local.getUTCDay() + 6) % 7;
    localStart = new Date(Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() - daysSinceMonday - ((periods - 1) * 7)
    ));
  } else if (groupBy === 'month') {
    localStart = new Date(Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth() - periods + 1,
      1
    ));
  } else {
    throw new HttpError(400, 'Unsupported dashboard trend grouping');
  }

  const buckets = Array.from({ length: periods }, (_value, index) => {
    if (groupBy === 'day') {
      return dateKey(new Date(localStart.getTime() + index * DAY_MS));
    }
    if (groupBy === 'week') {
      return dateKey(new Date(localStart.getTime() + index * 7 * DAY_MS));
    }
    return monthKey(new Date(Date.UTC(
      localStart.getUTCFullYear(),
      localStart.getUTCMonth() + index,
      1
    )));
  });

  return {
    start: calendarDateToUtc(localStart),
    end: new Date(now.getTime() + 1),
    buckets
  };
}

function formatMoney(value) {
  const [whole, fraction = ''] = String(value ?? '0').split('.');
  return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
}

function mysqlBucketExpression(groupBy, columnName) {
  const column = Prisma.raw(columnName);
  const localDate = Prisma.sql`DATE_ADD(${column}, INTERVAL 7 HOUR)`;

  if (groupBy === 'day') {
    return Prisma.sql`DATE_FORMAT(${localDate}, '%Y-%m-%d')`;
  }
  if (groupBy === 'week') {
    return Prisma.sql`DATE_FORMAT(
      DATE_SUB(${localDate}, INTERVAL WEEKDAY(${localDate}) DAY),
      '%Y-%m-%d'
    )`;
  }
  return Prisma.sql`DATE_FORMAT(${localDate}, '%Y-%m-01')`;
}

async function loadRevenueSummary(prisma, now) {
  const todayStart = getVietnamDayStart(now);
  const monthStart = getVietnamMonthStart(now);
  const [totals] = await prisma.$queryRaw(Prisma.sql`
    SELECT
      COALESCE(SUM(CASE
        WHEN p.paid_at >= ${todayStart} AND p.paid_at < ${now}
        THEN p.amount ELSE 0
      END), 0) AS revenue_today,
      COALESCE(SUM(CASE
        WHEN p.paid_at >= ${monthStart} AND p.paid_at < ${now}
        THEN p.amount ELSE 0
      END), 0) AS revenue_this_month,
      COALESCE(SUM(p.amount), 0) AS revenue_total
    FROM payments AS p
    INNER JOIN orders AS o ON o.order_id = p.order_id
    WHERE p.payment_status = 'PAID'
      AND o.order_status <> 'CANCELLED'
  `);
  return {
    today: formatMoney(totals?.revenue_today),
    thisMonth: formatMoney(totals?.revenue_this_month),
    total: formatMoney(totals?.revenue_total)
  };
}

function countValue(value) {
  return Number(value ?? 0);
}

function mapRecentOrder(order) {
  return {
    id: order.orderId.toString(),
    code: order.orderCode,
    customer: {
      id: order.user.userId.toString(),
      name: order.user.fullName,
      username: order.user.username
    },
    amount: order.finalAmount.toString(),
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    itemCount: order._count.items,
    createdAt: order.createdAt.toISOString()
  };
}

export async function getDashboardOverview(request, response) {
  const prisma = request.app.locals.prismaClient;
  const now = new Date();
  const todayStart = getVietnamDayStart(now);
  const monthStart = getVietnamMonthStart(now);
  const [
    revenue,
    orderGroups,
    productCount,
    inStockCount,
    customerCount,
    newCustomersToday,
    newCustomersThisMonth,
    pendingReviews,
    pendingReviewReports,
    recentOrders
  ] = await Promise.all([
    loadRevenueSummary(prisma, now),
    prisma.order.groupBy({
      by: ['orderStatus'],
      _count: { _all: true }
    }),
    prisma.product.count(),
    prisma.product.count({
      where: {
        variants: {
          some: { status: 'ACTIVE', stockQuantity: { gt: 0 } }
        }
      }
    }),
    prisma.user.count({ where: { role: 'CUSTOMER' } }),
    prisma.user.count({
      where: { role: 'CUSTOMER', createdAt: { gte: todayStart, lt: now } }
    }),
    prisma.user.count({
      where: { role: 'CUSTOMER', createdAt: { gte: monthStart, lt: now } }
    }),
    prisma.review.count({ where: { status: 'PENDING' } }),
    prisma.reviewReport.count({ where: { status: 'PENDING' } }),
    prisma.order.findMany({
      take: 10,
      orderBy: [{ createdAt: 'desc' }, { orderId: 'desc' }],
      select: {
        orderId: true,
        orderCode: true,
        finalAmount: true,
        orderStatus: true,
        paymentStatus: true,
        paymentMethod: true,
        createdAt: true,
        user: { select: { userId: true, fullName: true, username: true } },
        _count: { select: { items: true } }
      }
    })
  ]);

  const orderStatusCounts = Object.fromEntries(
    ORDER_STATUSES.map(status => [status, 0])
  );
  for (const group of orderGroups) {
    orderStatusCounts[group.orderStatus] = countValue(group._count._all);
  }

  response.status(200).json({
    timezone: VIETNAM_TIMEZONE,
    revenue,
    orders: {
      total: Object.values(orderStatusCounts).reduce((total, count) => total + count, 0),
      byStatus: orderStatusCounts
    },
    products: {
      total: productCount,
      inStock: inStockCount,
      outOfStock: productCount - inStockCount
    },
    customers: {
      total: customerCount,
      newToday: newCustomersToday,
      newThisMonth: newCustomersThisMonth
    },
    reviews: { pending: pendingReviews },
    reviewReports: { pending: pendingReviewReports },
    recentOrders: recentOrders.map(mapRecentOrder)
  });
}

export async function getDashboardTrends(request, response) {
  const prisma = request.app.locals.prismaClient;
  const { groupBy, periods } = request.dashboardTrendQuery;
  const now = new Date();
  const range = getVietnamTrendWindow(groupBy, periods, now);
  const [revenueRows, orderRows] = await Promise.all([
    prisma.$queryRaw(Prisma.sql`
      SELECT
        ${mysqlBucketExpression(groupBy, 'p.paid_at')} AS period,
        COALESCE(SUM(p.amount), 0) AS revenue
      FROM payments AS p
      INNER JOIN orders AS o ON o.order_id = p.order_id
      WHERE p.payment_status = 'PAID'
        AND p.paid_at IS NOT NULL
        AND o.order_status <> 'CANCELLED'
        AND p.paid_at >= ${range.start}
        AND p.paid_at < ${range.end}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw(Prisma.sql`
      SELECT
        ${mysqlBucketExpression(groupBy, 'o.created_at')} AS period,
        COUNT(*) AS order_count
      FROM orders AS o
      WHERE o.created_at >= ${range.start}
        AND o.created_at < ${range.end}
      GROUP BY period
      ORDER BY period ASC
    `)
  ]);

  const revenueByPeriod = new Map(
    revenueRows.map(row => [String(row.period).slice(0, 10), formatMoney(row.revenue)])
  );
  const ordersByPeriod = new Map(
    orderRows.map(row => [String(row.period).slice(0, 10), countValue(row.order_count)])
  );
  response.status(200).json({
    timezone: VIETNAM_TIMEZONE,
    groupBy,
    periods,
    from: range.start.toISOString(),
    to: now.toISOString(),
    data: range.buckets.map(period => ({
      period,
      revenue: revenueByPeriod.get(period) ?? '0.00',
      orders: ordersByPeriod.get(period) ?? 0
    }))
  });
}
