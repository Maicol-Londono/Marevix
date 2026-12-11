
import pg from 'pg';
import { hashPassword } from 'better-auth/crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable ${name} en .env.local de la raiz.`);
  return value;
};

async function askHidden(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error('Ejecuta desde una terminal interactiva.');
  }

  process.stdout.write(prompt);

  return new Promise((resolve) => {
    let buffer = '';

    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(buffer);
          return;
        }

        if (char === '\u0003') process.exit(130);
        if (char === '\u007f' || char === '\b') {
          buffer = buffer.slice(0, -1);
        } else {
          buffer += char;
        }
      }
    };

    process.stdin.on('data', onData);
  });
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('No se permite restablecer contrasenas en produccion.');
  }

  const rootEnv = join(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    '..',
    '.env.local'
  );

  process.loadEnvFile(rootEnv);

  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
    },
  });

  const email = values.email?.trim().toLowerCase();

  if (!email) {
    throw new Error('Uso: npm run dev:reset-password -- --email usuario@correo.com');
  }

  const password = await askHidden('Nueva contrasena (minimo 12 caracteres): ');

  if (password.length < 12) {
    throw new Error('La contrasena debe tener al menos 12 caracteres.');
  }

  const host = need('PGHOST');

  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    throw new Error(`Host ${host} rechazado: solo base local.`);
  }

  const client = new pg.Client({
    host,
    port: Number(need('PGPORT')),
    database: need('MAREVIX_DB_NAME'),
    user: need('PG_ADMIN_USER'),
    password: need('PG_ADMIN_PASSWORD'),
  });

  await client.connect();

  try {
    await client.query('BEGIN');

    const result = await client.query(
      `SELECT id
       FROM auth.users
       WHERE lower(email) = lower($1)
       FOR UPDATE`,
      [email]
    );

    if (result.rowCount !== 1) {
      throw new Error('Usuario no encontrado o resultado ambiguo.');
    }

    const userId = result.rows[0].id;

    const account = await client.query(
      `SELECT id
       FROM auth.accounts
       WHERE user_id = $1::uuid
         AND provider_id = 'credential'
       FOR UPDATE`,
      [userId]
    );

    if (account.rowCount !== 1) {
      throw new Error('Se esperaba exactamente una cuenta credential.');
    }

    const hash = await hashPassword(password);

    await client.query(
      `UPDATE auth.accounts
       SET password_hash = $1
       WHERE id = $2`,
      [hash, account.rows[0].id]
    );

    await client.query('COMMIT');

    console.log(`Contrasena actualizada correctamente para ${email}.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`Error: ${(error as Error).message}`);
  process.exit(1);
});
