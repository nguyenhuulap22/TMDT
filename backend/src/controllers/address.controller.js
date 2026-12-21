import { HttpError } from '../utils/http-error.js';
import { toAddressResponse } from '../utils/address-response.js';

function isRecordNotFound(error) {
  return error?.code === 'P2025';
}

function isForeignKeyError(error) {
  return error?.code === 'P2003';
}

async function withUserAddressLock(prisma, userId, operation) {
  return prisma.$transaction(async transaction => {
    // Serialize mutations per user, since the schema has no conditional unique default constraint.
    await transaction.$queryRaw`
      SELECT user_id FROM users WHERE user_id = ${userId} FOR UPDATE
    `;
    return operation(transaction);
  });
}

export async function listAddresses(request, response) {
  const addresses = await request.app.locals.prismaClient.address.findMany({
    where: { userId: request.user.userId },
    orderBy: [
      { isDefault: 'desc' },
      { createdAt: 'desc' },
      { addressId: 'desc' }
    ]
  });

  response.status(200).json({ addresses: addresses.map(toAddressResponse) });
}

export async function createAddress(request, response) {
  const prisma = request.app.locals.prismaClient;
  const userId = request.user.userId;
  const data = request.validatedBody;

  const address = await withUserAddressLock(prisma, userId, async transaction => {
    const addressCount = await transaction.address.count({ where: { userId } });
    const isDefault = data.isDefault === true || addressCount === 0;
    const now = new Date();

    if (isDefault) {
      await transaction.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false, updatedAt: now }
      });
    }

    const { isDefault: _requestedDefault, ...addressFields } = data;
    return transaction.address.create({
      data: {
        ...addressFields,
        userId,
        isDefault,
        createdAt: now,
        updatedAt: now
      }
    });
  });

  response.status(201).json({ address: toAddressResponse(address) });
}

export async function updateAddress(request, response) {
  const { addressId, user } = request;
  const prisma = request.app.locals.prismaClient;

  try {
    const address = await withUserAddressLock(prisma, user.userId, async transaction => {
      const ownedAddress = await transaction.address.findFirst({
        where: { addressId, userId: user.userId }
      });

      if (!ownedAddress) {
        throw new HttpError(404, 'Address not found');
      }

      return transaction.address.update({
        where: { addressId },
        data: {
          ...request.validatedBody,
          updatedAt: new Date()
        }
      });
    });

    response.status(200).json({ address: toAddressResponse(address) });
  } catch (error) {
    if (isRecordNotFound(error)) {
      throw new HttpError(404, 'Address not found');
    }
    throw error;
  }
}

export async function setDefaultAddress(request, response) {
  const { addressId, user } = request;
  const prisma = request.app.locals.prismaClient;

  const address = await withUserAddressLock(prisma, user.userId, async transaction => {
    const ownedAddress = await transaction.address.findFirst({
      where: { addressId, userId: user.userId }
    });

    if (!ownedAddress) {
      throw new HttpError(404, 'Address not found');
    }

    const now = new Date();
    await transaction.address.updateMany({
      where: { userId: user.userId, isDefault: true },
      data: { isDefault: false, updatedAt: now }
    });

    return transaction.address.update({
      where: { addressId },
      data: { isDefault: true, updatedAt: now }
    });
  });

  response.status(200).json({ address: toAddressResponse(address) });
}

export async function deleteAddress(request, response) {
  const { addressId, user } = request;
  const prisma = request.app.locals.prismaClient;

  try {
    await withUserAddressLock(prisma, user.userId, async transaction => {
      const ownedAddress = await transaction.address.findFirst({
        where: { addressId, userId: user.userId }
      });

      if (!ownedAddress) {
        throw new HttpError(404, 'Address not found');
      }

      let replacement;
      if (ownedAddress.isDefault) {
        replacement = await transaction.address.findFirst({
          where: { userId: user.userId, addressId: { not: addressId } },
          orderBy: [{ createdAt: 'desc' }, { addressId: 'desc' }]
        });

        if (!replacement) {
          throw new HttpError(409, 'Add or select a replacement default address before deleting this address');
        }
      }

      if (replacement) {
        await transaction.address.updateMany({
          where: { userId: user.userId, isDefault: true },
          data: { isDefault: false, updatedAt: new Date() }
        });
        await transaction.address.update({
          where: { addressId: replacement.addressId },
          data: { isDefault: true, updatedAt: new Date() }
        });
      }
      await transaction.address.delete({ where: { addressId } });
    });
  } catch (error) {
    if (isRecordNotFound(error)) {
      throw new HttpError(404, 'Address not found');
    }
    if (isForeignKeyError(error)) {
      throw new HttpError(409, 'Address is used by an existing order and cannot be deleted');
    }
    throw error;
  }

  response.status(200).json({ message: 'Address deleted successfully' });
}
