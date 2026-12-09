import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.ts';
import { connectionConfig, type MarevixRole } from './env.ts';

export type { PrismaClient };

export interface ClientOptions {
  /** Base de datos a la que conectar (por defecto la de desarrollo). */
  database: string;
  /** Tamano maximo del pool de conexiones (las pruebas usan 1 para forzar reutilizacion). */
  max?: number;
}

/**
 * Crea un cliente Prisma sobre `pg` con el rol de base de datos indicado.
 * La aplicacion usa 'app' (o 'platform' para operaciones de superadministrador); 'owner' solo migra.
 */
export function createPrisma(role: Exclude<MarevixRole, 'owner'>, opts: ClientOptions): PrismaClient {
  const cfg = connectionConfig(role, opts.database);
  const adapter = new PrismaPg({ ...cfg, max: opts.max ?? 5 });
  return new PrismaClient({ adapter });
}
