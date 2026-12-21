import jwt from 'jsonwebtoken';
import { HttpError } from './http-error.js';

export function createAccessToken(request, user) {
  const secret = request.app.locals.jwtSecret;

  if (!secret) {
    throw new HttpError(503, 'Authentication is not configured');
  }

  return jwt.sign(
    {
      sub: user.userId.toString(),
      ver: user.authVersion ?? 0
    },
    secret,
    {
      algorithm: 'HS256',
      expiresIn: request.app.locals.jwtExpiresIn
    }
  );
}
