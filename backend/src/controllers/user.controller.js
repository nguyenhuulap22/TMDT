import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

export function getProfile(request, response) {
  response.status(200).json({ user: toSafeUser(request.user) });
}

export async function updateProfile(request, response) {
  const prisma = request.app.locals.prismaClient;

  try {
    const user = await prisma.user.update({
      where: { userId: request.user.userId },
      data: {
        ...request.validatedBody,
        updatedAt: new Date()
      }
    });

    response.status(200).json({ user: toSafeUser(user) });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Username is already taken');
    }
    throw error;
  }
}

export async function changePassword(request, response) {
  const { currentPassword, newPassword } = request.validatedBody;

  if (!await verifyPassword(currentPassword, request.user.passwordHash)) {
    throw new HttpError(401, 'Current password is incorrect');
  }

  const prisma = request.app.locals.prismaClient;
  await prisma.user.update({
    where: { userId: request.user.userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      updatedAt: new Date()
    }
  });

  response.status(200).json({ message: 'Password changed successfully' });
}
