import { HttpError } from '../utils/http-error.js';
import { verifyPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';
import { createAccessToken } from '../utils/jwt-token.js';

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
