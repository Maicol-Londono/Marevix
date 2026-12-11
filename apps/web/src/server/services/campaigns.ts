// Servicio de campanas REALES (PostgreSQL). Todo corre en withTenant: la empresa y el usuario salen de la sesion validada,
// nunca del navegador. La autorizacion se aplica dos veces: aqui (mensaje claro) y en SQL por rol (migracion 0004).
import { dbReady } from '@/server/db';
import type { Viewer, Company } from '@/server/session';
import { parseCampaignInput, type Brief, type Parsed } from '@/server/brief';

export const CAN_EDIT_PLAN = ['client_admin', 'editor'] as const;
export const canEditPlan = (roleKey: string): boolean => (CAN_EDIT_PLAN as readonly string[]).includes(roleKey);

export interface CampaignRow {
  id: string; name: string; objective: string | null; status: 'DRAFT' | 'ACTIVE' | 'CLOSED';
  startsOn: string | null; endsOn: string | null; createdAt: Date; createdByName: string | null; brief: Partial<Brief>;
}

interface Raw {
  id: string; name: string; objective: string | null; status: CampaignRow['status']; starts_on: string | null; ends_on: string | null;
  created_at: Date; created_by_name: string | null; brief: Partial<Brief>;
}
const map = (r: Raw): CampaignRow => ({
  id: r.id, name: r.name, objective: r.objective, status: r.status, startsOn: r.starts_on, endsOn: r.ends_on,
  createdAt: r.created_at, createdByName: r.created_by_name, brief: r.brief ?? {},
});

export async function listCampaigns(viewer: Viewer, company: Company, status?: CampaignRow['status']): Promise<CampaignRow[]> {
  const db = await dbReady();
  const rows = await db.withTenant({ clientId: company.id, userId: viewer.userId }, (tx) => tx.$queryRaw<Raw[]>`
    SELECT c.id::text, c.name, c.objective, c.status::text AS status, to_char(c.starts_on,'YYYY-MM-DD') AS starts_on,
           to_char(c.ends_on,'YYYY-MM-DD') AS ends_on, c.created_at, u.name AS created_by_name, c.brief
      FROM campaigns c LEFT JOIN auth.users u ON u.id = c.created_by
     WHERE c.client_id = ${company.id}::uuid AND (${status ?? null}::text IS NULL OR c.status::text = ${status ?? null}::text)
     ORDER BY c.created_at DESC`);
  return rows.map(map);
}

export async function getCampaign(viewer: Viewer, company: Company, id: string): Promise<CampaignRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await dbReady();
  const rows = await db.withTenant({ clientId: company.id, userId: viewer.userId }, (tx) => tx.$queryRaw<Raw[]>`
    SELECT c.id::text, c.name, c.objective, c.status::text AS status, to_char(c.starts_on,'YYYY-MM-DD') AS starts_on,
           to_char(c.ends_on,'YYYY-MM-DD') AS ends_on, c.created_at, u.name AS created_by_name, c.brief
      FROM campaigns c LEFT JOIN auth.users u ON u.id = c.created_by
     WHERE c.client_id = ${company.id}::uuid AND c.id = ${id}::uuid`);
  return rows[0] ? map(rows[0]) : null;
}

export class ForbiddenError extends Error { constructor(msg = 'Su rol no permite esta acción.') { super(msg); this.name = 'ForbiddenError'; } }

export async function createCampaign(viewer: Viewer, company: Company, raw: Record<string, unknown>): Promise<Parsed<{ id: string }>> {
  if (!canEditPlan(company.roleKey)) throw new ForbiddenError('Solo un administrador o un editor puede crear campañas.');
  const parsed = parseCampaignInput(raw);
  if (!parsed.ok) return parsed;
  const v = parsed.value;
  const db = await dbReady();
  const id = await db.withTenant({ clientId: company.id, userId: viewer.userId }, async (tx) => {
    const r = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO campaigns (client_id, name, objective, status, starts_on, ends_on, created_by, brief)
      VALUES (${company.id}::uuid, ${v.name}, ${v.objective}, 'DRAFT', ${v.startsOn}::date, ${v.endsOn}::date, ${viewer.userId}::uuid, ${JSON.stringify(v.brief)}::jsonb)
      RETURNING id::text`;
    const cid = r[0]!.id;
    await tx.$executeRaw`
      INSERT INTO audit_logs (client_id, actor_user_id, action, entity_type, entity_id, metadata)
      VALUES (${company.id}::uuid, ${viewer.userId}::uuid, 'campaign.created', 'campaign', ${cid}::uuid, ${JSON.stringify({ name: v.name })}::jsonb)`;
    return cid;
  });
  return { ok: true, value: { id } };
}
