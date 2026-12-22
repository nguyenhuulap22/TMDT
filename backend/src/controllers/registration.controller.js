import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual
} from 'node:crypto';
import { hashPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';
import { createAccessToken } from '../utils/jwt-token.js';
import { HttpError } from '../utils/http-error.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const SEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;
const MAX_OTP_ATTEMPTS = 5;

function isUniqueConstraintError(error) {
  return error?.code === 'P2002';
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function digestOtp(secret, challengeId, email, otp) {
  return createHmac('sha256', secret)
    .update(`registration-otp:${challengeId}:${email}:${otp}`)
    .digest('hex');
}

function digestRegistration(secret, registration) {
  const payload = JSON.stringify({
    email: registration.email,
    username: registration.username,
    fullName: registration.fullName,
    phone: registration.phone ?? null,
    password: registration.password
  });
  return createHmac('sha256', secret)
    .update(`registration-payload:${payload}`)
    .digest('hex');
}

function constantTimeHexMatch(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function nowFor(request) {
  return request.app.locals.clock();
}

function assertRegistrationConfigured(request) {
  if (!request.app.locals.jwtSecret) {
    throw new HttpError(503, 'Authentication is not configured');
  }
  if (typeof request.app.locals.registrationOtpEmailSender !== 'function') {
    throw new HttpError(503, 'Email verification is not configured');
  }
}

function getSendWindow(challenge, now) {
  if (challenge && now.getTime() - challenge.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
    throw new HttpError(429, 'Vui lòng đợi trước khi gửi lại mã xác thực.');
  }

  const inWindow = challenge
    && now.getTime() - challenge.windowStartedAt.getTime() < SEND_WINDOW_MS;
  const sendCount = inWindow ? challenge.sendCount : 0;
  if (sendCount >= MAX_SENDS_PER_WINDOW) {
    throw new HttpError(429, 'Đã vượt quá số lần gửi mã. Vui lòng thử lại sau.');
  }

  return {
    sendCount: sendCount + 1,
    windowStartedAt: inWindow ? challenge.windowStartedAt : now
  };
}

async function deliverOtp(request, challenge, otp, now) {
  try {
    await request.app.locals.registrationOtpEmailSender({
      to: challenge.email,
      otp
    });
  } catch (error) {
    await request.app.locals.prismaClient.registrationEmailOtpChallenge.updateMany({
      where: { challengeId: challenge.challengeId },
      data: { attempts: MAX_OTP_ATTEMPTS, expiresAt: now }
    });
    throw error;
  }
}

function otpResponse(challenge, challengeToken, now) {
  return {
    challengeId: challenge.challengeId,
    ...(challengeToken ? { challengeToken } : {}),
    email: challenge.email,
    expiresAt: challenge.expiresAt.toISOString(),
    resendAvailableAt: new Date(now.getTime() + RESEND_COOLDOWN_MS).toISOString()
  };
}

export async function register(request, response) {
  assertRegistrationConfigured(request);
  const registration = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const [existingEmail, existingUsername] = await Promise.all([
    prisma.user.findUnique({ where: { email: registration.email } }),
    prisma.user.findUnique({ where: { username: registration.username } })
  ]);
  if (existingEmail || existingUsername) {
    throw new HttpError(409, 'Email or username is already registered');
  }

  const now = nowFor(request);
  const existingChallenge = await prisma.registrationEmailOtpChallenge.findUnique({
    where: { email: registration.email }
  });
  if (existingChallenge
    && existingChallenge.expiresAt > now
    && existingChallenge.attempts < MAX_OTP_ATTEMPTS) {
    throw new HttpError(409, 'Email verification is already in progress. Use the resend option.');
  }

  const sendWindow = getSendWindow(existingChallenge, now);
  const challengeId = randomUUID();
  const challengeToken = randomBytes(32).toString('base64url');
  const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const challengeData = {
    challengeId,
    email: registration.email,
    challengeTokenHash: sha256(challengeToken),
    otpHash: digestOtp(request.app.locals.jwtSecret, challengeId, registration.email, otp),
    registrationPayloadHash: digestRegistration(request.app.locals.jwtSecret, registration),
    attempts: 0,
    sendCount: sendWindow.sendCount,
    windowStartedAt: sendWindow.windowStartedAt,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS),
    createdAt: now
  };

  let challenge;
  try {
    challenge = existingChallenge
      ? await prisma.registrationEmailOtpChallenge.update({
        where: { email: registration.email },
        data: challengeData
      })
      : await prisma.registrationEmailOtpChallenge.create({ data: challengeData });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Email verification is already in progress. Use the resend option.');
    }
    throw error;
  }

  await deliverOtp(request, challenge, otp, now);
  response.status(202).json(otpResponse(challenge, challengeToken, now));
}

export async function resendRegistrationOtp(request, response) {
  assertRegistrationConfigured(request);
  const { challengeId, challengeToken } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const challenge = await prisma.registrationEmailOtpChallenge.findUnique({
    where: { challengeId }
  });
  if (!challenge || !constantTimeHexMatch(
    challenge.challengeTokenHash,
    sha256(challengeToken)
  )) {
    throw new HttpError(401, 'Phiên xác thực không hợp lệ. Vui lòng đăng ký lại.');
  }

  const now = nowFor(request);
  const sendWindow = getSendWindow(challenge, now);
  const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const update = await prisma.registrationEmailOtpChallenge.updateMany({
    where: {
      challengeId,
      challengeTokenHash: challenge.challengeTokenHash,
      lastSentAt: challenge.lastSentAt
    },
    data: {
      otpHash: digestOtp(request.app.locals.jwtSecret, challengeId, challenge.email, otp),
      attempts: 0,
      sendCount: sendWindow.sendCount,
      windowStartedAt: sendWindow.windowStartedAt,
      lastSentAt: now,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS)
    }
  });
  if (update.count !== 1) {
    throw new HttpError(409, 'Phiên xác thực đã thay đổi. Vui lòng tải lại trang.');
  }

  const updatedChallenge = {
    ...challenge,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS)
  };
  await deliverOtp(request, updatedChallenge, otp, now);
  response.status(200).json(otpResponse(updatedChallenge, null, now));
}

export async function verifyRegistrationOtp(request, response) {
  assertRegistrationConfigured(request);
  if (!request.app.locals.jwtSecret) {
    throw new HttpError(503, 'Authentication is not configured');
  }

  const { challengeId, challengeToken, otp, registration } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const challenge = await prisma.registrationEmailOtpChallenge.findUnique({
    where: { challengeId }
  });
  if (!challenge || !constantTimeHexMatch(
    challenge.challengeTokenHash,
    sha256(challengeToken)
  )) {
    throw new HttpError(401, 'Phiên xác thực không hợp lệ. Vui lòng đăng ký lại.');
  }

  const now = nowFor(request);
  if (challenge.expiresAt <= now) {
    throw new HttpError(410, 'Mã xác thực đã hết hạn. Hãy gửi lại mã mới.');
  }
  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    throw new HttpError(429, 'Bạn đã nhập sai quá số lần cho phép. Hãy gửi lại mã mới.');
  }
  if (registration.email !== challenge.email
    || !constantTimeHexMatch(
      challenge.registrationPayloadHash,
      digestRegistration(request.app.locals.jwtSecret, registration)
    )) {
    throw new HttpError(400, 'Thông tin đăng ký không khớp với phiên xác thực.');
  }

  const expectedOtpHash = digestOtp(
    request.app.locals.jwtSecret,
    challengeId,
    challenge.email,
    otp
  );
  if (!constantTimeHexMatch(challenge.otpHash, expectedOtpHash)) {
    const updated = await prisma.registrationEmailOtpChallenge.updateMany({
      where: {
        challengeId,
        challengeTokenHash: challenge.challengeTokenHash,
        otpHash: challenge.otpHash,
        expiresAt: { gt: now },
        attempts: { lt: MAX_OTP_ATTEMPTS }
      },
      data: { attempts: { increment: 1 } }
    });
    if (updated.count !== 1) {
      throw new HttpError(409, 'Mã xác thực đã thay đổi. Hãy nhập mã mới nhất.');
    }
    throw new HttpError(400, 'Mã xác thực không đúng.');
  }

  const passwordHash = await hashPassword(registration.password);
  let result;
  try {
    result = await prisma.$transaction(async transaction => {
      const current = await transaction.registrationEmailOtpChallenge.findUnique({
        where: { challengeId }
      });
      if (!current) return { error: new HttpError(410, 'Phiên xác thực không còn hợp lệ.') };
      if (!constantTimeHexMatch(
        current.challengeTokenHash,
        sha256(challengeToken)
      )) {
        return { error: new HttpError(401, 'Phiên xác thực không hợp lệ.') };
      }
      if (current.expiresAt <= now) {
        return { error: new HttpError(410, 'Mã xác thực đã hết hạn. Hãy gửi lại mã mới.') };
      }
      if (current.attempts >= MAX_OTP_ATTEMPTS) {
        return { error: new HttpError(429, 'Bạn đã nhập sai quá số lần cho phép. Hãy gửi lại mã mới.') };
      }

      const consumed = await transaction.registrationEmailOtpChallenge.deleteMany({
        where: {
          challengeId,
          email: registration.email,
          challengeTokenHash: current.challengeTokenHash,
          otpHash: expectedOtpHash,
          registrationPayloadHash: challenge.registrationPayloadHash,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS }
        }
      });
      if (consumed.count !== 1) {
        return { error: new HttpError(409, 'Mã xác thực đã được sử dụng hoặc thay đổi.') };
      }

      const user = await transaction.user.create({
        data: {
          email: registration.email,
          username: registration.username,
          fullName: registration.fullName,
          phone: registration.phone ?? null,
          passwordHash,
          role: 'CUSTOMER',
          status: 'ACTIVE',
          emailVerifiedAt: now,
          createdAt: now,
          updatedAt: now
        }
      });
      return { user };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new HttpError(409, 'Email or username is already registered');
    }
    throw error;
  }

  if (result.error) throw result.error;
  response.status(201).json({
    token: createAccessToken(request, result.user),
    user: toSafeUser(result.user)
  });
}
