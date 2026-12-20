import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.env.DOTENV_CONFIG_PATH = resolve(backendDirectory, '.env');

const [
  { env },
  { prisma },
  { hashPassword, passwordSchema },
  { registerSchema },
  { z }
] = await Promise.all([
  import('../src/config/env.js'),
  import('../src/config/prisma.js'),
  import('../src/utils/password.js'),
  import('../src/auth/auth.schemas.js'),
  import('zod')
]);

const bootstrapInputSchema = registerSchema.pick({
  email: true,
  username: true
}).extend({
  fullName: z.string().trim().min(1).max(100),
  password: passwordSchema
}).strict();

const lockName = 'idolmate-first-admin-bootstrap';
const lockTimeoutSeconds = 15;

class BootstrapError extends Error {}

function promptHidden(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(new BootstrapError('Run this script in an interactive terminal.'));
  }

  return new Promise((resolvePrompt, rejectPrompt) => {
    const wasRaw = stdin.isRaw;
    const wasPaused = stdin.isPaused();
    let value = '';
    let settled = false;

    stdout.write(`${label}: `);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();

    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      if (wasPaused) stdin.pause();
      else stdin.resume();
      stdout.write('\n');
    };

    const finish = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) rejectPrompt(error);
      else resolvePrompt(value);
    };

    const onData = chunk => {
      for (const character of chunk) {
        if (character === '\u0003') {
          finish(new BootstrapError('Input cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = Array.from(value).slice(0, -1).join('');
        } else if (character >= ' ') {
          value += character;
        }
      }
    };

    stdin.on('data', onData);
  });
}

async function collectInput() {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new BootstrapError('Run this script in an interactive terminal.');
  }
  if (process.argv.length > 2) {
    throw new BootstrapError('Do not pass credentials as command-line arguments; use the prompts.');
  }

  const prompt = createInterface({ input: stdin, output: stdout, terminal: true });
  let email;
  let username;
  let fullName;
  try {
    email = await prompt.question('Email: ');
    username = await prompt.question('Username: ');
    fullName = await prompt.question('Full name: ');
  } finally {
    prompt.close();
  }

  const password = await promptHidden('Password (input hidden)');
  const passwordConfirmation = await promptHidden('Confirm password (input hidden)');
  if (password !== passwordConfirmation) {
    throw new BootstrapError('The passwords do not match.');
  }

  const result = bootstrapInputSchema.safeParse({ email, username, fullName, password });
  if (!result.success) {
    throw new BootstrapError(result.error.issues.map(issue => issue.message).join('; '));
  }

  return result.data;
}

async function createFirstAdmin(input) {
  if (!env.DATABASE_URL?.trim()) {
    throw new BootstrapError('Database configuration is missing.');
  }

  const lockRows = await prisma.$queryRaw`
    SELECT GET_LOCK(${lockName}, ${lockTimeoutSeconds}) AS acquired,
           CONNECTION_ID() AS connection_id
  `;
  const lock = lockRows[0];
  if (Number(lock?.acquired) !== 1) {
    throw new BootstrapError('Could not acquire the MySQL bootstrap lock.');
  }

  const ownerConnectionId = lock.connection_id;
  let failure;

  try {
    await prisma.$transaction(async transaction => {
      const adminCount = await transaction.user.count({
        where: { role: 'ADMIN' }
      });
      if (adminCount > 0) {
        throw new BootstrapError('An ADMIN already exists; no account was changed.');
      }

      const existingUser = await transaction.user.findFirst({
        where: {
          OR: [
            { email: input.email },
            { username: input.username }
          ]
        },
        select: { userId: true }
      });
      if (existingUser) {
        throw new BootstrapError('The email or username is already in use; no account was changed.');
      }

      const now = new Date();
      await transaction.user.create({
        data: {
          email: input.email,
          username: input.username,
          fullName: input.fullName,
          passwordHash: await hashPassword(input.password),
          role: 'ADMIN',
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now
        },
        select: { userId: true }
      });
    }, {
      isolationLevel: 'Serializable',
      maxWait: 10000,
      timeout: 30000
    });
  } catch (error) {
    failure = error;
  }

  try {
    await prisma.$queryRaw`
      SELECT RELEASE_LOCK(${lockName}) AS released,
             CONNECTION_ID() AS connection_id
    `;
  } catch {
    // Disconnecting the Prisma pool below closes the lock-owning MySQL session.
  }

  if (failure) throw failure;
}

async function main() {
  let failure;
  let disconnectFailed = false;

  try {
    const input = await collectInput();
    await createFirstAdmin(input);
  } catch (error) {
    failure = error;
  } finally {
    try {
      await prisma.$disconnect();
    } catch {
      disconnectFailed = true;
    }
  }

  if (disconnectFailed) {
    console.error('Prisma disconnect failed; verify that the process exited and release any remaining database session.');
    process.exitCode = 1;
    return;
  }

  if (failure) {
    if (failure instanceof BootstrapError) {
      console.error(failure.message);
    } else if (failure?.code === 'P2002') {
      console.error('The email or username is already in use; no existing account was changed.');
    } else {
      console.error(`ADMIN bootstrap failed (database error code: ${failure?.code ?? 'unknown'}). No credentials were printed.`);
    }
    process.exitCode = 1;
    return;
  }

  console.log('The first ADMIN account was created. Sign in through the existing login API.');
}

await main();
