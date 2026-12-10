// Identidad y empresa activa, SIEMPRE resueltas en el servidor: sesion validada por Better Auth + estado global ACTIVE +
// membresia ACTIVA leida con RLS (withUser). Nada de esto viene del navegador (ni cookie de empresa, ni cabecera, ni parametro).
import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuth } from '@/server/auth';
import { dbReady } from '@/server/db';

export interface Company { readonly id: string; readonly slug: string; readonly name: string; readonly roleKey: string }
export interface Viewer { readonly userId: string; readonly email: string; readonly name: string; readonly company: Company | null }

interface Row { status: string; client_id: string | null; slug: string | null; trade_name: string | null; role_key: string | null }

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const db = await dbReady();
  const rows = await db.withUser({ userId: session.user.id }, (tx) => tx.$queryRaw<Row[]>`
    SELECT u.status::text AS status, m.client_id::text AS client_id, c.slug, c.trade_name, r.key AS role_key
      FROM auth.users u
      LEFT JOIN memberships m ON m.user_id = u.id AND m.status = 'ACTIVE'
      LEFT JOIN clients c ON c.id = m.client_id AND c.status = 'ACTIVE'
      LEFT JOIN roles r ON r.id = m.role_id AND r.scope = 'CLIENT'
     WHERE u.id = ${session.user.id}::uuid
     ORDER BY m.created_at NULLS LAST, c.slug`);
  const first = rows[0];
  if (!first || first.status !== 'ACTIVE') return null;
  const active = rows.find((r) => r.client_id && r.slug && r.trade_name && r.role_key);
  return {
    userId: session.user.id, email: session.user.email, name: session.user.name,
    company: active ? { id: active.client_id!, slug: active.slug!, name: active.trade_name!, roleKey: active.role_key! } : null,
  };
});

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect('/login');
  return v;
}

/** Para paginas que necesitan empresa activa. */
export async function requireCompany(): Promise<{ viewer: Viewer; company: Company }> {
  const viewer = await requireViewer();
  if (!viewer.company) redirect('/sin-empresa');
  return { viewer, company: viewer.company };
}
