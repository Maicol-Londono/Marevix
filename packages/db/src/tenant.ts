import { AsyncLocalStorage } from 'node:async_hooks';
import type { PrismaClient } from './client.ts';

/** Cliente de transaccion interactiva de Prisma (lo unico que debe usar el codigo de negocio). */
export type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

export interface TenantContext {
  readonly clientId: string;
  readonly userId: string;
}

export class TenantContextConflictError extends Error {
  constructor() {
    super('withTenant anidado con un contexto distinto: no se permite cambiar de empresa dentro de una transaccion.');
    this.name = 'TenantContextConflictError';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function uuid(v: string, what: string): string {
  if (!UUID.test(v)) throw new Error(`${what} invalido (se esperaba un UUID)`);
  return v;
}

interface Active { key: string; tx: Tx }
const als = new AsyncLocalStorage<Active>();

/** Uso interno (platform.ts). `onStart` corre una sola vez, en la transaccion externa, tras fijar el contexto. */
export async function runInContext<T>(
  prisma: PrismaClient, clientId: string, userId: string, fn: (tx: Tx) => Promise<T>,
  onStart?: (tx: Tx) => Promise<void>,
): Promise<T> {
  const key = `${clientId}|${userId}`;
  const active = als.getStore();
  if (active) {
    // Anidado: mismo contexto = se une a la transaccion externa (si falla, revierte todo); distinto = error.
    if (active.key !== key) throw new TenantContextConflictError();
    return fn(active.tx);
  }
  return prisma.$transaction(async (tx) => {
    // set_config(..., true) = local a ESTA transaccion. Nunca SET de sesion: con conexiones reutilizadas
    // o con un pooler en modo transaccion el contexto no puede filtrarse a otra peticion.
    await tx.$queryRaw`SELECT set_config('app.client_id', ${clientId}, true), set_config('app.user_id', ${userId}, true)`;
    if (onStart) await onStart(tx);
    return als.run({ key, tx }, () => fn(tx));
  });
}

/** Ejecuta `fn` en UNA transaccion con la empresa activa y el usuario fijados para RLS. */
export function withTenant<T>(prisma: PrismaClient, ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return runInContext(prisma, uuid(ctx.clientId, 'clientId'), uuid(ctx.userId, 'userId'), fn);
}
