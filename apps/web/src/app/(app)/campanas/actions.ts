'use server';
import { redirect } from 'next/navigation';
import { requireCompany } from '@/server/session';
import { createCampaign, ForbiddenError } from '@/server/services/campaigns';

export interface CampaignFormState { errors: string[]; values: Record<string, string | string[]> }

export async function createCampaignAction(_prev: CampaignFormState, fd: FormData): Promise<CampaignFormState> {
  const { viewer, company } = await requireCompany(); // empresa y rol salen del servidor, nunca del formulario
  const raw: Record<string, unknown> = {
    name: fd.get('name'), objective: fd.get('objective'), startsOn: fd.get('startsOn'), endsOn: fd.get('endsOn'),
    servicio: fd.get('servicio'), publicoObjetivo: fd.get('publicoObjetivo'), idioma: fd.get('idioma'),
    cantidadPublicaciones: fd.get('cantidadPublicaciones'), indicaciones: fd.get('indicaciones'), canales: fd.getAll('canales'),
  };
  const values: CampaignFormState['values'] = {};
  for (const [k, v] of Object.entries(raw)) values[k] = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v : '';
  let id: string;
  try {
    const r = await createCampaign(viewer, company, raw);
    if (!r.ok) return { errors: r.errors, values };
    id = r.value.id;
  } catch (e) {
    if (e instanceof ForbiddenError) return { errors: [e.message], values };
    console.error('createCampaignAction', e instanceof Error ? e.message : 'error');
    return { errors: ['No se pudo crear la campaña. Intente de nuevo.'], values };
  }
  redirect(`/campanas/${id}`);
}
