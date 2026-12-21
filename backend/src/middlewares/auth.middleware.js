import jwt from 'jsonwebtoken';
import { HttpError } from '../utils/http-error.js';

export async function authenticate(request, _response, next) {
  const authorization = request.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    next(new HttpError(401, 'Authentication required'));
    return;
  }

  const secret = request.app.locals.jwtSecret;
  if (!secret) {
    next(new HttpError(503, 'Authentication is not configured'));
    return;
  }

  let payload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch {
    next(new HttpError(401, 'Invalid or expired token'));
    return;
  }

  if (!payload || typeof payload !== 'object' || !/^[1-9]\d*$/.test(payload.sub ?? '')) {
    next(new HttpError(401, 'Invalid or expired token'));
    return;
  }

  try {
    const user = await request.app.locals.prismaClient.user.findUnique({
      where: { userId: BigInt(payload.sub) }
    });

    if (!user || user.status !== 'ACTIVE') {
      next(new HttpError(403, 'Account is not active'));
      return;
    }

    const tokenVersion = payload.ver ?? 0;
    if (!Number.isSafeInteger(tokenVersion) || tokenVersion !== (user.authVersion ?? 0)) {
      next(new HttpError(401, 'Session expired. Please sign in again.'));
      return;
    }

    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles) {
  return (request, _response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      next(new HttpError(403, 'Insufficient permissions'));
      return;
    }

    next();
  };
}
