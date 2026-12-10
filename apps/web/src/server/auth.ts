// Better Auth, configuracion minima y segura. Usa el rol marevix_auth (solo esquema auth) y NUNCA marevix_app/platform.
//  - Registro publico DESHABILITADO: las cuentas se crean por invitacion (etapa 4) o con el acceso de desarrollo documentado.
//  - Sin verificacion por correo, sin recuperacion de contrasena, sin proveedores sociales ni plugins (superficie minima).
//  - La cuenta global debe estar ACTIVE para abrir sesion.
//  - Se crea al primer uso (no al compilar), para que "next build" no necesite credenciales.
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { Pool } from 'pg';

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}. Ejecute "npm run setup:web-env" (ver docs/SETUP_WINDOWS.md).`);
  return v;
}

function build() {
  const host = need('PGHOST');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error(`Host ${host} rechazado: solo base local.`);

  const g = globalThis as unknown as { __marevixAuthPool?: Pool };
  const pool = (g.__marevixAuthPool ??= new Pool({
    host, port: Number(need('PGPORT')), database: process.env.MAREVIX_DB_NAME ?? 'marevix_dev',
    user: 'marevix_auth', password: need('MAREVIX_AUTH_PASSWORD'), max: 5,
    options: '-c search_path=auth',                // las tablas de Better Auth viven en el esquema auth
  }));
  const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';

  return betterAuth({
    baseURL,
    secret: need('BETTER_AUTH_SECRET'),
    trustedOrigins: [...new Set([baseURL, baseURL.replace('//localhost', '//127.0.0.1')])],
    database: pool,
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12, maxPasswordLength: 128, autoSignIn: false },
    user: {
      modelName: 'users',
      fields: { emailVerified: 'email_verified', createdAt: 'created_at', updatedAt: 'updated_at' },
      additionalFields: { status: { type: 'string', required: false, input: false } },
    },
    session: {
      modelName: 'sessions',
      fields: { userId: 'user_id', expiresAt: 'expires_at', ipAddress: 'ip', userAgent: 'user_agent', createdAt: 'created_at', updatedAt: 'updated_at' },
      expiresIn: 60 * 60 * 12,
      updateAge: 60 * 30,
    },
    account: {
      modelName: 'accounts',
      fields: { accountId: 'account_id', providerId: 'provider_id', userId: 'user_id', password: 'password_hash', createdAt: 'created_at' },
    },
    verification: {
      modelName: 'verifications',
      fields: { expiresAt: 'expires_at', createdAt: 'created_at' },
    },
    advanced: {
      // El esquema auth.* es propio (migracion 0001) y no incluye columnas de OAuth ni de imagen que Better Auth espera por defecto
      // (users.image, accounts.accessToken..., updatedAt de accounts/verifications). Sin proveedores sociales no se usan: se desactiva
      // la validacion de esquema en lugar de alterar tablas de auth sin autorizacion. Las pruebas de integracion cubren el inicio de sesion.
      database: { generateId: 'uuid', validateSchema: false },
      useSecureCookies: baseURL.startsWith('https://'),
    },
    rateLimit: { enabled: true, window: 60, max: 30 },
    databaseHooks: {
      session: {
        create: {
          // Una cuenta global INACTIVE no abre sesion.
          before: async (session) => {
            const r = await pool.query('SELECT status FROM users WHERE id = $1', [session.userId]);
            if (r.rows[0]?.status !== 'ACTIVE') return false;
            return undefined;
          },
        },
      },
    },
    plugins: [nextCookies()],                      // debe ir al final: fija la cookie desde acciones de servidor
  });
}

type Auth = ReturnType<typeof build>;
const holder = globalThis as unknown as { __marevixAuth?: Auth };

export function getAuth(): Auth {
  holder.__marevixAuth ??= build();
  return holder.__marevixAuth;
}
