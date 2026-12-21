import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const testDatabaseUrl = process.env.BLINDBOX_TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  console.error('Refusing to seed: BLINDBOX_TEST_DATABASE_URL is not configured.');
  process.exit(1);
}

const prisma = new PrismaClient({
  datasources: { db: { url: testDatabaseUrl } }
});
const seriesSlug = 'idolmate-test-blindbox';
const now = new Date();
const figures = [
  { name: 'Star Buddy', secret: false },
  { name: 'Moon Buddy', secret: false },
  { name: 'Cloud Buddy', secret: false },
  { name: 'Berry Buddy', secret: false },
  { name: 'Comet Buddy', secret: false },
  { name: 'Dream Buddy', secret: false },
  { name: 'Starlight Secret', secret: true }
];

async function seedBlindboxTestData() {
  const [database] = await prisma.$queryRaw`SELECT DATABASE() AS databaseName`;
  if (!database?.databaseName || !/(^|[_-])test([_-]|$)/i.test(database.databaseName)) {
    throw new Error('Refusing to seed: the connected database name is not marked as a test database.');
  }

  return prisma.$transaction(async transaction => {
    let series = await transaction.blindboxSeries.findUnique({
      where: { slug: seriesSlug }
    });
    let seriesCreated = false;

    if (!series) {
      series = await transaction.blindboxSeries.create({
        data: {
          seriesName: 'Blind Box Test Series',
          slug: seriesSlug,
          subtitle: 'Dữ liệu thử nghiệm IDOLMATE',
          description: 'Series seed tối thiểu để kiểm thử Random, Select và Full Set.',
          randomPrice: '39.00',
          fullSetPrice: '199.00',
          randomStock: 20,
          fullSetStock: 0,
          secretRate: '5.00',
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now
        }
      });
      seriesCreated = true;
    }

    let figuresCreated = 0;
    for (const [index, figure] of figures.entries()) {
      const existing = await transaction.blindboxFigure.findUnique({
        where: {
          seriesId_figureName: {
            seriesId: series.seriesId,
            figureName: figure.name
          }
        }
      });
      if (existing) continue;

      await transaction.blindboxFigure.create({
        data: {
          seriesId: series.seriesId,
          figureName: figure.name,
          isSecret: figure.secret,
          selectPrice: '25.00',
          selectStock: figure.secret ? 3 : 20,
          status: 'ACTIVE',
          displayOrder: index,
          createdAt: now,
          updatedAt: now
        }
      });
      figuresCreated += 1;
    }

    return { seriesCreated, figuresCreated };
  });
}

try {
  const result = await seedBlindboxTestData();
  console.log(
    `Blind Box test seed complete (${seriesSlug}): `
    + `${result.seriesCreated ? 'created' : 'kept existing'} series; `
    + `${result.figuresCreated} figures created; existing records were left unchanged.`
  );
} catch (error) {
  const message = error.message?.startsWith('Refusing to seed:')
    ? error.message
    : `Blind Box test seed failed (error code: ${error.code || error.name || 'unknown'}).`;
  console.error(message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
