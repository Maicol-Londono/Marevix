// Entrada ordinaria de @marevix/db. No exporta el cliente Prisma ni createPrisma a proposito.
// La entrada privilegiada de plataforma es @marevix/db/platform (ver platform.ts).
export { createAppDb, type AppDb } from './app-db.ts';
export { TenantContextConflictError, type Tx, type TenantContext, type UserContext } from './tenant.ts';
export { UnsafeDatabaseRoleError } from './guard.ts';
