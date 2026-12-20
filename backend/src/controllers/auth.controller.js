import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';
import { createAccessToken } from '../utils/jwt-token.js';

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

export async function register(request, response) {
  const { email, username, password, fullName, phone } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;

  if (!request.app.locals.jwtSecret) {
    throw new HttpError(503, 'Authentication is not configured');
  }

  const [existingEmail, existingUsername] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.user.findUnique({ where: { username } })
  ]);

  if (existingEmail || existingUsername) {
    throw new HttpError(409, 'Email or username is already registered');
  }

  const now = new Date();
  try {
    const user = await prisma.user.create({
      data: {
        email,
        username,
        fullName: fullName ?? username,
        phone: phone ?? null,
        passwordHash: await hashPassword(password),
        role: 'CUSTOMER',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now
      }
    });

    response.status(201).json({
      token: createAccessToken(request, user),
      user: toSafeUser(user)
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Email or username is already registered');
    }
    throw error;
  }
}

export async function login(request, response) {
  const { email, password } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;

  if (!request.app.locals.jwtSecret) {
    throw new HttpError(503, 'Authentication is not configured');
  }

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new HttpError(401, 'Invalid email or password');
  }

  if (user.status !== 'ACTIVE') {
    throw new HttpError(403, 'Account is not active');
  }

  if (!await verifyPassword(password, user.passwordHash)) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const now = new Date();
  const updatedUser = await prisma.user.update({
    where: { userId: user.userId },
    data: { lastLoginAt: now, updatedAt: now }
  });

  response.status(200).json({
    token: createAccessToken(request, updatedUser),
    user: toSafeUser(updatedUser)
  });
}

export function getCurrentUser(request, response) {
  response.status(200).json({ user: toSafeUser(request.user) });
}

export function logout(_request, response) {
  response.status(200).json({
    message: 'Logged out. Remove this token on the client; it remains valid until expiration.'
  });
}
