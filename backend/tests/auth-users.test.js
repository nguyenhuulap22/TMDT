import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { requireRole } from '../src/middlewares/auth.middleware.js';
import { hashPassword } from '../src/utils/password.js';

const jwtSecret = 'test-secret-with-more-than-thirty-two-characters';
const validPassword = 'Mascot#2026';
const passwordHash = await hashPassword(validPassword);

function makeUser(overrides = {}) {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    userId: 1n,
    username: 'testuser',
    email: 'test@example.com',
    fullName: 'Test User',
    passwordHash,
    phone: null,
    avatarUrl: null,
    role: 'CUSTOMER',
    status: 'ACTIVE',
    authVersion: 0,
    emailVerifiedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function makeApp(initialUsers = [], { emailSender, passwordResetEmailSender } = {}) {
  const users = initialUsers.map(user => ({ ...user }));
  const challenges = [];
  const passwordResetChallenges = [];
  const sentEmails = [];
  const sentPasswordResetEmails = [];
  let currentTime = new Date('2026-01-01T00:00:00.000Z');
  let nextId = users.reduce((maximum, user) => Number(user.userId) > maximum
    ? Number(user.userId)
    : maximum, 0) + 1;

  const matchesWhere = (row, where) => Object.entries(where).every(([key, expected]) => {
    const actual = row[key];
    if (expected instanceof Date) return actual instanceof Date && actual.getTime() === expected.getTime();
    if (expected && typeof expected === 'object') {
      return Object.entries(expected).every(([operator, value]) => {
        if (operator === 'gt') return actual > value;
        if (operator === 'gte') return actual >= value;
        if (operator === 'lt') return actual < value;
        if (operator === 'lte') return actual <= value;
        return false;
      });
    }
    return actual === expected;
  });

  const prismaClient = {
    user: {
      async findUnique({ where }) {
        return users.find(user => Object.entries(where)
          .every(([key, value]) => user[key] === value)) ?? null;
      },
      async create({ data }) {
        if (users.some(user => user.email === data.email || user.username === data.username)) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }

        const user = {
          userId: BigInt(nextId++),
          authVersion: 0,
          ...data,
          phone: null,
          avatarUrl: null
        };
        users.push(user);
        return user;
      },
      async update({ where, data }) {
        const user = users.find(candidate => candidate.userId === where.userId);
        if (!user) throw new Error('User not found');
        if (data.username && users.some(candidate =>
          candidate !== user && candidate.username === data.username
        )) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }

        const { authVersion, ...fields } = data;
        Object.assign(user, fields);
        if (authVersion?.increment !== undefined) user.authVersion += authVersion.increment;
        else if (authVersion !== undefined) user.authVersion = authVersion;
        return user;
      }
    },
    registrationEmailOtpChallenge: {
      async findUnique({ where }) {
        return challenges.find(challenge => matchesWhere(challenge, where)) ?? null;
      },
      async create({ data }) {
        if (challenges.some(challenge => challenge.email === data.email)) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        const challenge = { ...data };
        challenges.push(challenge);
        return challenge;
      },
      async update({ where, data }) {
        const challenge = challenges.find(item => matchesWhere(item, where));
        if (!challenge) throw new Error('Challenge not found');
        Object.assign(challenge, data);
        return challenge;
      },
      async updateMany({ where, data }) {
        const matching = challenges.filter(challenge => matchesWhere(challenge, where));
        for (const challenge of matching) {
          for (const [key, value] of Object.entries(data)) {
            if (value && typeof value === 'object' && 'increment' in value) {
              challenge[key] += value.increment;
            } else {
              challenge[key] = value;
            }
          }
        }
        return { count: matching.length };
      },
      async deleteMany({ where }) {
        const matching = challenges.filter(challenge => matchesWhere(challenge, where));
        for (const challenge of matching) challenges.splice(challenges.indexOf(challenge), 1);
        return { count: matching.length };
      }
    },
    passwordResetOtpChallenge: {
      async findUnique({ where }) {
        return passwordResetChallenges.find(challenge => matchesWhere(challenge, where)) ?? null;
      },
      async create({ data }) {
        if (passwordResetChallenges.some(challenge => challenge.email === data.email)) {
          const error = new Error('Unique constraint');
          error.code = 'P2002';
          throw error;
        }
        const challenge = { ...data };
        passwordResetChallenges.push(challenge);
        return challenge;
      },
      async updateMany({ where, data }) {
        const matching = passwordResetChallenges.filter(challenge => matchesWhere(challenge, where));
        for (const challenge of matching) {
          for (const [key, value] of Object.entries(data)) {
            if (value && typeof value === 'object' && 'increment' in value) {
              challenge[key] += value.increment;
            } else {
              challenge[key] = value;
            }
          }
        }
        return { count: matching.length };
      }
    }
  };
  prismaClient.$transaction = async callback => callback(prismaClient);

  const testEmailSender = emailSender || (async email => { sentEmails.push(email); });
  const testPasswordResetEmailSender = passwordResetEmailSender
    || (async email => { sentPasswordResetEmails.push(email); });
  const app = createApp({
    prismaClient,
    jwtSecret,
    jwtExpiresIn: '1h',
    registrationOtpEmailSender: testEmailSender,
    passwordResetOtpEmailSender: testPasswordResetEmailSender,
    clock: () => new Date(currentTime)
  });
  app.locals.sentEmails = sentEmails;
  app.locals.sentPasswordResetEmails = sentPasswordResetEmails;
  return {
    app,
    users,
    challenges,
    passwordResetChallenges,
    sentEmails,
    sentPasswordResetEmails,
    advanceTime(milliseconds) {
      currentTime = new Date(currentTime.getTime() + milliseconds);
    }
  };
}

function resetChallengeBody(challenge, otp) {
  return {
    challengeId: challenge.challengeId,
    challengeToken: challenge.challengeToken,
    otp
  };
}

function registration(password = validPassword, overrides = {}) {
  return {
    email: 'new@example.com',
    username: 'newuser',
    fullName: 'New User',
    password,
    ...overrides
  };
}

async function registerAndGetToken(app) {
  const start = await request(app)
    .post('/api/v1/auth/register')
    .send(registration());
  assert.equal(start.status, 202);
  const verification = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, app.locals.sentEmails.at(-1).otp));
  assert.equal(verification.status, 201);
  return verification.body.token;
}

function verificationBody(challenge, otp, input = registration()) {
  return {
    challengeId: challenge.challengeId,
    challengeToken: challenge.challengeToken,
    otp,
    registration: {
      email: input.email.trim().toLowerCase(),
      username: input.username.trim(),
      password: input.password,
      fullName: input.fullName.trim(),
      phone: input.phone ?? null
    }
  };
}

test('registers a CUSTOMER and does not return the password hash', async () => {
  const { app, users } = makeApp();
  const input = registration(' Mascot#2026 ', { fullName: '  New User  ' });
  const start = await request(app)
    .post('/api/v1/auth/register')
    .send(input);
  assert.equal(users.length, 0);
  const response = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, app.locals.sentEmails.at(-1).otp, input));
  const exactPassword = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'new@example.com', password: ' Mascot#2026 ' });
  const trimmedPassword = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'new@example.com', password: 'Mascot#2026' });

  assert.equal(start.status, 202);
  assert.equal(app.locals.sentEmails[0].to, 'new@example.com');
  assert.match(app.locals.sentEmails[0].otp, /^\d{6}$/);
  assert.equal(response.status, 201);
  assert.equal(response.body.user.role, 'CUSTOMER');
  assert.equal(response.body.user.status, 'ACTIVE');
  assert.equal(response.body.user.fullName, 'New User');
  assert.ok(response.body.user.emailVerifiedAt);
  assert.equal(Object.hasOwn(response.body.user, 'passwordHash'), false);
  assert.equal(users.length, 1);
  assert.equal(users[0].fullName, 'New User');
  assert.notEqual(users[0].passwordHash, ' Mascot#2026 ');
  assert.equal(exactPassword.status, 200);
  assert.equal(trimmedPassword.status, 401);
});

test('requires a valid OTP bound to the registration session before creating an account', async () => {
  const { app, users, challenges, sentEmails } = makeApp();
  const start = await request(app)
    .post('/api/v1/auth/register')
    .send(registration());
  const otherRegistration = registration(validPassword, { fullName: 'Another Person' });
  const mismatched = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, sentEmails[0].otp, otherRegistration));
  const wrongCode = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, sentEmails[0].otp === '000000' ? '000001' : '000000'));
  const verified = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, sentEmails[0].otp));
  const reused = await request(app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(start.body, sentEmails[0].otp));

  assert.equal(start.status, 202);
  assert.equal(mismatched.status, 400);
  assert.equal(wrongCode.status, 400);
  assert.equal(verified.status, 201);
  assert.equal(reused.status, 401);
  assert.equal(users.length, 1);
  assert.equal(challenges.length, 0);
});

test('expires OTPs after five minutes and limits incorrect attempts', async () => {
  const expired = makeApp();
  const expiredStart = await request(expired.app)
    .post('/api/v1/auth/register')
    .send(registration());
  expired.advanceTime(5 * 60 * 1000 + 1);
  const expiredVerify = await request(expired.app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(expiredStart.body, expired.sentEmails[0].otp));

  const limited = makeApp();
  const limitedStart = await request(limited.app)
    .post('/api/v1/auth/register')
    .send(registration());
  const wrongCode = limited.sentEmails[0].otp === '000000' ? '000001' : '000000';
  const attempts = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    attempts.push(await request(limited.app)
      .post('/api/v1/auth/register/verify')
      .send(verificationBody(limitedStart.body, wrongCode)));
  }
  const locked = await request(limited.app)
    .post('/api/v1/auth/register/verify')
    .send(verificationBody(limitedStart.body, limited.sentEmails[0].otp));

  assert.equal(expiredVerify.status, 410);
  assert.equal(expired.users.length, 0);
  assert.ok(attempts.every(response => response.status === 400));
  assert.equal(locked.status, 429);
  assert.equal(limited.users.length, 0);
});

test('resends only after cooldown and enforces the per-email hourly send limit', async () => {
  const { app, sentEmails, advanceTime } = makeApp();
  const start = await request(app)
    .post('/api/v1/auth/register')
    .send(registration());
  const payload = {
    challengeId: start.body.challengeId,
    challengeToken: start.body.challengeToken
  };
  const early = await request(app)
    .post('/api/v1/auth/register/resend')
    .send(payload);
  advanceTime(60 * 1000);
  const resend = await request(app)
    .post('/api/v1/auth/register/resend')
    .send(payload);
  advanceTime(60 * 1000);
  await request(app).post('/api/v1/auth/register/resend').send(payload);
  advanceTime(60 * 1000);
  await request(app).post('/api/v1/auth/register/resend').send(payload);
  advanceTime(60 * 1000);
  await request(app).post('/api/v1/auth/register/resend').send(payload);
  advanceTime(60 * 1000);
  const overLimit = await request(app)
    .post('/api/v1/auth/register/resend')
    .send(payload);

  assert.equal(early.status, 429);
  assert.equal(resend.status, 200);
  assert.equal(sentEmails.length, 5);
  assert.equal(sentEmails.at(-1).to, 'new@example.com');
  assert.equal(overLimit.status, 429);
});

test('requires a valid full name and email during registration', async () => {
  const { app, users } = makeApp();
  const missingName = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { fullName: undefined }));
  const shortName = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { fullName: 'A' }));
  const missingEmail = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { email: undefined }));

  assert.equal(missingName.status, 400);
  assert.equal(shortName.status, 400);
  assert.equal(missingEmail.status, 400);
  assert.equal(users.length, 0);
});

test('rejects duplicate email and self-assigned roles', async () => {
  const { app } = makeApp([makeUser()]);
  const duplicate = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { email: 'test@example.com' }));
  const duplicateUsername = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { username: 'testuser' }));
  const adminRole = await request(app)
    .post('/api/v1/auth/register')
    .send(registration(validPassword, { role: 'ADMIN' }));

  assert.equal(duplicate.status, 409);
  assert.equal(duplicateUsername.status, 409);
  assert.equal(adminRole.status, 400);
});

test('enforces each password policy requirement without trimming the password', async () => {
  const { app } = makeApp();
  const invalidPasswords = [
    'idolmate@123',
    'IDOLMATE@123',
    'Idolmate123',
    'Ab@123'
  ];

  for (const password of invalidPasswords) {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send(registration(password));
    assert.equal(response.status, 400, password);
  }
});

test('logs in with the correct password and rejects an incorrect password', async () => {
  const { app } = makeApp([makeUser()]);
  const valid = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'TEST@example.com', password: validPassword });
  const invalid = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'test@example.com', password: 'Wrong#Password1' });
  const missingUser = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'missing@example.com', password: validPassword });

  assert.equal(valid.status, 200);
  assert.ok(valid.body.token);
  assert.equal(Object.hasOwn(valid.body.user, 'passwordHash'), false);
  assert.equal(invalid.status, 401);
  assert.equal(missingUser.status, 401);
  assert.equal(missingUser.body.error, invalid.body.error);
});

test('blocks INACTIVE and BANNED accounts', async () => {
  for (const status of ['INACTIVE', 'BANNED']) {
    const { app } = makeApp([makeUser({ status })]);
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'test@example.com', password: validPassword });
    assert.equal(response.status, 403, status);
  }
});

test('accepts a valid JWT and rejects an invalid JWT', async () => {
  const { app } = makeApp();
  const token = await registerAndGetToken(app);
  const valid = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${token}`);
  const invalid = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', 'Bearer invalid-token');

  assert.equal(valid.status, 200);
  assert.equal(valid.body.user.username, 'newuser');
  assert.equal(invalid.status, 401);
});

test('requires a Bearer token and rejects an expired JWT', async () => {
  const { app } = makeApp();
  const expiredToken = jwt.sign(
    { sub: '1', ver: 0 },
    jwtSecret,
    { algorithm: 'HS256', expiresIn: '-1s' }
  );
  const missing = await request(app).get('/api/v1/auth/me');
  const expired = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${expiredToken}`);

  assert.equal(missing.status, 401);
  assert.equal(missing.body.error, 'Authentication required');
  assert.equal(expired.status, 401);
  assert.equal(expired.body.error, 'Invalid or expired token');
});

test('serves the profile and explains that JWT logout does not revoke the token', async () => {
  const { app } = makeApp();
  const token = await registerAndGetToken(app);
  const profile = await request(app)
    .get('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`);
  const logout = await request(app)
    .post('/api/v1/auth/logout')
    .set('Authorization', `Bearer ${token}`);

  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, 'new@example.com');
  assert.equal(logout.status, 200);
  assert.match(logout.body.message, /remains valid until expiration/i);
});

test('blocks CUSTOMER access to ADMIN-only middleware', () => {
  let receivedError;
  requireRole('ADMIN')(
    { user: { role: 'CUSTOMER' } },
    {},
    error => { receivedError = error; }
  );

  assert.equal(receivedError.statusCode, 403);

  let allowed = false;
  requireRole('ADMIN')(
    { user: { role: 'ADMIN' } },
    {},
    () => { allowed = true; }
  );
  assert.equal(allowed, true);
});

test('updates only allowed profile fields', async () => {
  const { app } = makeApp();
  const token = await registerAndGetToken(app);
  const updated = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ username: 'updateduser', phone: '0123456789' });
  const forbidden = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ role: 'ADMIN' });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.user.username, 'updateduser');
  assert.equal(updated.body.user.phone, '0123456789');
  assert.equal(forbidden.status, 400);
});

test('changes password, rejects an incorrect current password and revokes older sessions', async () => {
  const { app } = makeApp();
  const token = await registerAndGetToken(app);
  const failed = await request(app)
    .patch('/api/v1/users/me/password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: 'Wrong#Password1', newPassword: 'Third#2026' });
  const changed = await request(app)
    .patch('/api/v1/users/me/password')
    .set('Authorization', `Bearer ${token}`)
    .send({ currentPassword: validPassword, newPassword: 'Another#2026' });
  const oldSession = await request(app)
    .get('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`)
  const newSession = await request(app)
    .get('/api/v1/users/me')
    .set('Authorization', `Bearer ${changed.body.token}`);
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'new@example.com', password: 'Another#2026' });

  assert.equal(failed.status, 401);
  assert.equal(changed.status, 200);
  assert.ok(changed.body.token);
  assert.equal(Object.hasOwn(changed.body.user, 'passwordHash'), false);
  assert.equal(oldSession.status, 401);
  assert.equal(oldSession.body.error, 'Session expired. Please sign in again.');
  assert.equal(newSession.status, 200);
  assert.equal(login.status, 200);
});

test('starts password reset with a generic response and only emails registered active accounts', async () => {
  const { app, passwordResetChallenges, sentPasswordResetEmails } = makeApp([makeUser()]);
  const registered = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'TEST@example.com' });
  const registeredCooldown = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  const unknown = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'missing@example.com' });
  const unknownCooldown = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'missing@example.com' });

  assert.equal(registered.status, 202);
  assert.equal(registeredCooldown.status, 429);
  assert.equal(unknown.status, 202);
  assert.equal(unknownCooldown.status, 429);
  assert.equal(registered.body.message, unknown.body.message);
  assert.equal(registeredCooldown.body.error, unknownCooldown.body.error);
  assert.equal(passwordResetChallenges[0].challengeId, registered.body.challengeId);
  assert.equal(Object.hasOwn(registered.body, 'email'), false);
  assert.equal(sentPasswordResetEmails.length, 1);
  assert.equal(sentPasswordResetEmails[0].to, 'test@example.com');
  assert.match(sentPasswordResetEmails[0].otp, /^\d{6}$/);
});

test('limits password reset OTP attempts and sends, and expires reset codes', async () => {
  const limited = makeApp([makeUser()]);
  const start = await request(limited.app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  const wrongCode = limited.sentPasswordResetEmails[0].otp === '000000' ? '000001' : '000000';
  const failedAttempts = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    failedAttempts.push(await request(limited.app)
      .post('/api/v1/auth/password/forgot/verify')
      .send(resetChallengeBody(start.body, wrongCode)));
  }
  const locked = await request(limited.app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, limited.sentPasswordResetEmails[0].otp));
  assert.ok(failedAttempts.every(response => response.status === 400));
  assert.equal(locked.status, 429);

  const expired = makeApp([makeUser()]);
  const expiredStart = await request(expired.app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  expired.advanceTime(5 * 60 * 1000 + 1);
  const expiredVerify = await request(expired.app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(expiredStart.body, expired.sentPasswordResetEmails[0].otp));
  assert.equal(expiredVerify.status, 410);

  const resendLimit = makeApp([makeUser()]);
  const resendStart = await request(resendLimit.app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  for (let resend = 0; resend < 4; resend += 1) {
    resendLimit.advanceTime(60 * 1000);
    const response = await request(resendLimit.app)
      .post('/api/v1/auth/password/forgot/resend')
      .send({
        challengeId: resendStart.body.challengeId,
        challengeToken: resendStart.body.challengeToken
      });
    assert.equal(response.status, 200);
  }
  resendLimit.advanceTime(60 * 1000);
  const overLimit = await request(resendLimit.app)
    .post('/api/v1/auth/password/forgot/resend')
    .send({
      challengeId: resendStart.body.challengeId,
      challengeToken: resendStart.body.challengeToken
    });
  assert.equal(overLimit.status, 429);
  assert.equal(resendLimit.sentPasswordResetEmails.length, 5);
});

test('requires the resend cooldown and accepts only the latest password reset code', async () => {
  const { app, sentPasswordResetEmails, advanceTime } = makeApp([makeUser()]);
  const start = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  const firstOtp = sentPasswordResetEmails[0].otp;
  const earlyResend = await request(app)
    .post('/api/v1/auth/password/forgot/resend')
    .send({
      challengeId: start.body.challengeId,
      challengeToken: start.body.challengeToken
    });
  advanceTime(60 * 1000);
  const resent = await request(app)
    .post('/api/v1/auth/password/forgot/resend')
    .send({
      challengeId: start.body.challengeId,
      challengeToken: start.body.challengeToken
    });
  const oldOtp = await request(app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, firstOtp));
  const latestOtp = await request(app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, sentPasswordResetEmails[1].otp));

  assert.equal(earlyResend.status, 429);
  assert.equal(resent.status, 200);
  assert.equal(oldOtp.status, 400);
  assert.equal(latestOtp.status, 200);
});

test('requires a verified one-time reset token and revokes previous sessions after reset', async () => {
  const { app } = makeApp([makeUser()]);
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'test@example.com', password: validPassword });
  const start = await request(app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  const resetPayload = {
    challengeId: start.body.challengeId,
    challengeToken: start.body.challengeToken,
    resetToken: 'unverified-reset-token-that-is-long-enough',
    password: 'NewPassword#2026'
  };
  const unverified = await request(app)
    .post('/api/v1/auth/password/reset')
    .send(resetPayload);
  const verified = await request(app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, app.locals.sentPasswordResetEmails[0].otp));
  const reusedOtp = await request(app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, app.locals.sentPasswordResetEmails[0].otp));
  const changed = await request(app)
    .post('/api/v1/auth/password/reset')
    .send({ ...resetPayload, resetToken: verified.body.resetToken });
  const reused = await request(app)
    .post('/api/v1/auth/password/reset')
    .send({ ...resetPayload, resetToken: verified.body.resetToken });
  const oldSession = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${login.body.token}`);
  const newPasswordLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'test@example.com', password: 'NewPassword#2026' });
  const oldPasswordLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'test@example.com', password: validPassword });

  assert.equal(login.status, 200);
  assert.equal(unverified.status, 403);
  assert.equal(verified.status, 200);
  assert.ok(verified.body.resetToken);
  assert.equal(reusedOtp.status, 410);
  assert.equal(changed.status, 200);
  assert.equal(reused.status, 403);
  assert.equal(oldSession.status, 401);
  assert.equal(newPasswordLogin.status, 200);
  assert.equal(oldPasswordLogin.status, 401);
});

test('expires reset permission after five minutes and rejects weak replacement passwords', async () => {
  const expired = makeApp([makeUser()]);
  const start = await request(expired.app)
    .post('/api/v1/auth/password/forgot')
    .send({ email: 'test@example.com' });
  const verified = await request(expired.app)
    .post('/api/v1/auth/password/forgot/verify')
    .send(resetChallengeBody(start.body, expired.sentPasswordResetEmails[0].otp));
  const weakPassword = await request(expired.app)
    .post('/api/v1/auth/password/reset')
    .send({
      challengeId: start.body.challengeId,
      challengeToken: start.body.challengeToken,
      resetToken: verified.body.resetToken,
      password: 'weak'
    });
  expired.advanceTime(5 * 60 * 1000 + 1);
  const expiredPermission = await request(expired.app)
    .post('/api/v1/auth/password/reset')
    .send({
      challengeId: start.body.challengeId,
      challengeToken: start.body.challengeToken,
      resetToken: verified.body.resetToken,
      password: 'NewPassword#2026'
    });

  assert.equal(verified.status, 200);
  assert.equal(weakPassword.status, 400);
  assert.equal(expiredPermission.status, 403);
});
