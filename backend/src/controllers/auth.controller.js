import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual
} from 'node:crypto';
import { HttpError } from '../utils/http-error.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { toSafeUser } from '../utils/user-response.js';
import { createAccessToken } from '../utils/jwt-token.js';

const PASSWORD_RESET_OTP_TTL_MS = 5 * 60 * 1000;
const PASSWORD_RESET_RESEND_COOLDOWN_MS = 60 * 1000;
const PASSWORD_RESET_SEND_WINDOW_MS = 60 * 60 * 1000;
const PASSWORD_RESET_MAX_SENDS = 5;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function passwordResetOtpDigest(secret, email, otp) {
  return createHmac('sha256', secret)
    .update(`password-reset-otp:${email}:${otp}`)
    .digest('hex');
}

function constantTimeHexMatch(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function assertPasswordResetConfigured(request) {
  if (!request.app.locals.jwtSecret) {
    throw new HttpError(503, 'Authentication is not configured');
  }
  if (typeof request.app.locals.passwordResetOtpEmailSender !== 'function') {
    throw new HttpError(503, 'Email verification is not configured');
  }
}

function passwordResetChallengeResponse(challenge, challengeToken, resendAvailableAt) {
  return {
    challengeId: challenge.challengeId,
    challengeToken,
    expiresAt: challenge.expiresAt.toISOString(),
    resendAvailableAt: resendAvailableAt.toISOString(),
    message: 'Nếu email đã đăng ký, mã xác thực sẽ được gửi đến hộp thư của bạn.'
  };
}

function hasPasswordResetPermission(challenge, challengeToken, resetTokenHash, now) {
  return Boolean(challenge
    && constantTimeHexMatch(challenge.challengeTokenHash, sha256(challengeToken))
    && challenge.verifiedAt
    && challenge.resetExpiresAt
    && challenge.resetExpiresAt > now
    && constantTimeHexMatch(challenge.resetTokenHash, resetTokenHash));
}

function sendWindowFor(challenge, now) {
  const inWindow = challenge
    && now.getTime() - challenge.windowStartedAt.getTime() < PASSWORD_RESET_SEND_WINDOW_MS;
  const sendCount = inWindow ? challenge.sendCount : 0;
  return {
    inWindow,
    sendCount,
    windowStartedAt: inWindow ? challenge.windowStartedAt : now
  };
}

async function deliverPasswordResetOtp(request, challengeId, email, otp, now) {
  const user = await request.app.locals.prismaClient.user.findUnique({ where: { email } });
  if (!user || user.status !== 'ACTIVE') return;

  try {
    await request.app.locals.passwordResetOtpEmailSender({ to: email, otp });
  } catch (error) {
    await request.app.locals.prismaClient.passwordResetOtpChallenge.updateMany({
      where: { challengeId, email },
      data: { otpHash: null, attempts: PASSWORD_RESET_MAX_ATTEMPTS, expiresAt: now }
    });
    throw error;
  }
}

async function issuePasswordResetChallenge(request, email) {
  assertPasswordResetConfigured(request);
  const prisma = request.app.locals.prismaClient;
  const now = request.app.locals.clock();
  const existing = await prisma.passwordResetOtpChallenge.findUnique({ where: { email } });
  const window = sendWindowFor(existing, now);
  const cooldownActive = existing
    && now.getTime() - existing.lastSentAt.getTime() < PASSWORD_RESET_RESEND_COOLDOWN_MS;
  if (cooldownActive) {
    throw new HttpError(429, 'Vui lòng đợi trước khi gửi lại mã.');
  }
  if (window.sendCount >= PASSWORD_RESET_MAX_SENDS) {
    throw new HttpError(429, 'Bạn đã gửi tối đa 5 mã trong một giờ. Vui lòng thử lại sau.');
  }

  const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const challengeId = randomUUID();
  const challengeToken = randomBytes(32).toString('base64url');
  const challengeData = {
    challengeId,
    email,
    challengeTokenHash: sha256(challengeToken),
    otpHash: passwordResetOtpDigest(request.app.locals.jwtSecret, email, otp),
    resetTokenHash: null,
    resetExpiresAt: null,
    attempts: 0,
    sendCount: window.sendCount + 1,
    windowStartedAt: window.windowStartedAt,
    lastSentAt: now,
    expiresAt: new Date(now.getTime() + PASSWORD_RESET_OTP_TTL_MS),
    verifiedAt: null,
    createdAt: now
  };

  let challenge;
  if (existing) {
    const updated = await prisma.passwordResetOtpChallenge.updateMany({
      where: {
        challengeId: existing.challengeId,
        challengeTokenHash: existing.challengeTokenHash,
        lastSentAt: existing.lastSentAt
      },
      data: challengeData
    });
    if (updated.count !== 1) {
      throw new HttpError(409, 'Yêu cầu đã thay đổi. Vui lòng thử lại.');
    }
    challenge = challengeData;
  } else {
    try {
      challenge = await prisma.passwordResetOtpChallenge.create({ data: challengeData });
    } catch (error) {
      if (error?.code === 'P2002') {
        throw new HttpError(409, 'Yêu cầu đã thay đổi. Vui lòng thử lại.');
      }
      throw error;
    }
  }

  await deliverPasswordResetOtp(request, challengeId, email, otp, now);
  const resendAvailableAt = challenge.sendCount >= PASSWORD_RESET_MAX_SENDS
    && now.getTime() - challenge.windowStartedAt.getTime() < PASSWORD_RESET_SEND_WINDOW_MS
    ? new Date(challenge.windowStartedAt.getTime() + PASSWORD_RESET_SEND_WINDOW_MS)
    : new Date(challenge.lastSentAt.getTime() + PASSWORD_RESET_RESEND_COOLDOWN_MS);
  return passwordResetChallengeResponse(challenge, challengeToken, resendAvailableAt);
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

export async function requestPasswordReset(request, response) {
  const result = await issuePasswordResetChallenge(request, request.validatedBody.email);
  response.status(202).json(result);
}

export async function resendPasswordResetOtp(request, response) {
  assertPasswordResetConfigured(request);
  const { challengeId, challengeToken } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const challenge = await prisma.passwordResetOtpChallenge.findUnique({
    where: { challengeId }
  });
  if (!challenge || !constantTimeHexMatch(
    challenge.challengeTokenHash,
    sha256(challengeToken)
  )) {
    throw new HttpError(401, 'Phiên xác thực không hợp lệ. Vui lòng nhập lại email.');
  }

  const now = request.app.locals.clock();
  const window = sendWindowFor(challenge, now);
  if (now.getTime() - challenge.lastSentAt.getTime() < PASSWORD_RESET_RESEND_COOLDOWN_MS) {
    throw new HttpError(429, 'Vui lòng đợi trước khi gửi lại mã.');
  }
  if (window.sendCount >= PASSWORD_RESET_MAX_SENDS) {
    throw new HttpError(429, 'Bạn đã gửi tối đa 5 mã trong một giờ. Vui lòng thử lại sau.');
  }

  const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const expiresAt = new Date(now.getTime() + PASSWORD_RESET_OTP_TTL_MS);
  const updated = await prisma.passwordResetOtpChallenge.updateMany({
    where: {
      challengeId,
      challengeTokenHash: challenge.challengeTokenHash,
      lastSentAt: challenge.lastSentAt
    },
    data: {
      otpHash: passwordResetOtpDigest(request.app.locals.jwtSecret, challenge.email, otp),
      resetTokenHash: null,
      resetExpiresAt: null,
      attempts: 0,
      sendCount: window.sendCount + 1,
      windowStartedAt: window.windowStartedAt,
      lastSentAt: now,
      expiresAt,
      verifiedAt: null
    }
  });
  if (updated.count !== 1) {
    throw new HttpError(409, 'Mã xác thực đã thay đổi. Vui lòng thử lại.');
  }

  await deliverPasswordResetOtp(request, challengeId, challenge.email, otp, now);
  const resendAvailableAt = window.sendCount + 1 >= PASSWORD_RESET_MAX_SENDS
    ? new Date(window.windowStartedAt.getTime() + PASSWORD_RESET_SEND_WINDOW_MS)
    : new Date(now.getTime() + PASSWORD_RESET_RESEND_COOLDOWN_MS);
  response.status(200).json(
    passwordResetChallengeResponse({ ...challenge, expiresAt }, challengeToken, resendAvailableAt)
  );
}

export async function verifyPasswordResetOtp(request, response) {
  assertPasswordResetConfigured(request);
  const { challengeId, challengeToken, otp } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const challenge = await prisma.passwordResetOtpChallenge.findUnique({
    where: { challengeId }
  });
  if (!challenge || !constantTimeHexMatch(
    challenge.challengeTokenHash,
    sha256(challengeToken)
  )) {
    throw new HttpError(401, 'Phiên xác thực không hợp lệ. Vui lòng nhập lại email.');
  }

  const now = request.app.locals.clock();
  if (challenge.expiresAt <= now || !challenge.otpHash) {
    throw new HttpError(410, 'Mã xác thực đã hết hạn. Hãy gửi lại mã mới.');
  }
  if (challenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
    throw new HttpError(429, 'Bạn đã nhập sai quá số lần cho phép. Hãy gửi lại mã mới.');
  }

  const expectedOtpHash = passwordResetOtpDigest(request.app.locals.jwtSecret, challenge.email, otp);
  if (!constantTimeHexMatch(challenge.otpHash, expectedOtpHash)) {
    const updated = await prisma.passwordResetOtpChallenge.updateMany({
      where: {
        challengeId,
        challengeTokenHash: challenge.challengeTokenHash,
        otpHash: challenge.otpHash,
        expiresAt: { gt: now },
        attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS }
      },
      data: { attempts: { increment: 1 } }
    });
    if (updated.count !== 1) {
      throw new HttpError(409, 'Mã xác thực đã thay đổi. Hãy nhập mã mới nhất.');
    }
    throw new HttpError(400, 'Mã xác thực không đúng.');
  }

  const user = await prisma.user.findUnique({ where: { email: challenge.email } });
  if (!user || user.status !== 'ACTIVE') {
    throw new HttpError(400, 'Mã xác thực không đúng hoặc đã hết hạn.');
  }

  const resetToken = randomBytes(32).toString('base64url');
  const consumed = await prisma.passwordResetOtpChallenge.updateMany({
    where: {
      challengeId,
      challengeTokenHash: challenge.challengeTokenHash,
      otpHash: challenge.otpHash,
      expiresAt: { gt: now },
      attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS },
      resetTokenHash: null
    },
    data: {
      otpHash: null,
      resetTokenHash: sha256(resetToken),
      verifiedAt: now,
      resetExpiresAt: new Date(now.getTime() + PASSWORD_RESET_OTP_TTL_MS)
    }
  });
  if (consumed.count !== 1) {
    throw new HttpError(409, 'Mã xác thực đã được sử dụng hoặc thay đổi.');
  }

  response.status(200).json({ resetToken });
}

export async function resetPassword(request, response) {
  assertPasswordResetConfigured(request);
  const { challengeId, challengeToken, resetToken, password } = request.validatedBody;
  const prisma = request.app.locals.prismaClient;
  const now = request.app.locals.clock();
  const resetTokenHash = sha256(resetToken);
  const currentChallenge = await prisma.passwordResetOtpChallenge.findUnique({
    where: { challengeId }
  });
  if (!hasPasswordResetPermission(currentChallenge, challengeToken, resetTokenHash, now)) {
    throw new HttpError(403, 'Vui lòng xác thực mã trước khi đặt lại mật khẩu.');
  }
  const passwordHash = await hashPassword(password);

  const result = await prisma.$transaction(async transaction => {
    const challenge = await transaction.passwordResetOtpChallenge.findUnique({
      where: { challengeId }
    });
    if (!hasPasswordResetPermission(challenge, challengeToken, resetTokenHash, now)) {
      return { error: new HttpError(403, 'Vui lòng xác thực mã trước khi đặt lại mật khẩu.') };
    }

    const user = await transaction.user.findUnique({ where: { email: challenge.email } });
    if (!user || user.status !== 'ACTIVE') {
      return { error: new HttpError(403, 'Yêu cầu đặt lại mật khẩu không còn hợp lệ.') };
    }

    const consumed = await transaction.passwordResetOtpChallenge.updateMany({
      where: {
        challengeId,
        challengeTokenHash: challenge.challengeTokenHash,
        resetTokenHash,
        verifiedAt: challenge.verifiedAt,
        resetExpiresAt: { gt: now }
      },
      data: { resetTokenHash: null, verifiedAt: null, resetExpiresAt: null }
    });
    if (consumed.count !== 1) {
      return { error: new HttpError(403, 'Yêu cầu đặt lại mật khẩu đã được sử dụng.') };
    }

    const updatedUser = await transaction.user.update({
      where: { userId: user.userId },
      data: {
        passwordHash,
        authVersion: { increment: 1 },
        updatedAt: now
      }
    });
    return { user: updatedUser };
  });

  if (result.error) throw result.error;
  response.status(200).json({ message: 'Password reset successfully' });
}
