// Validacion pura del brief de generacion (sin dependencias: se prueba desde packages/db/tests).
// El brief se guarda en campaigns.brief (jsonb) y es el unico dato que viaja a n8n junto con el contexto de la campana.

export const CHANNELS = ['instagram', 'linkedin', 'facebook'] as const;
export type ChannelCode = (typeof CHANNELS)[number];
export const LANGUAGES = ['es', 'en'] as const;
export const MAX_PUBLICATIONS = 12;

export interface Brief {
  readonly servicio: string;
  readonly publicoObjetivo: string;
  readonly canales: readonly ChannelCode[];
  readonly idioma: (typeof LANGUAGES)[number];
  readonly cantidadPublicaciones: number;
  readonly indicaciones: string;
}

export interface CampaignInput {
  readonly name: string;
  readonly objective: string;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly brief: Brief;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const isDate = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** `raw` es un objeto plano (por ejemplo desde FormData). Nunca confia en tipos: todo se revalida. */
export function parseCampaignInput(raw: Record<string, unknown>): Parsed<CampaignInput> {
  const errors: string[] = [];
  const name = text(raw.name);
  if (name.length < 3 || name.length > 120) errors.push('El nombre de la campaña debe tener entre 3 y 120 caracteres.');
  const objective = text(raw.objective);
  if (objective.length < 5 || objective.length > 500) errors.push('El objetivo debe tener entre 5 y 500 caracteres.');
  const servicio = text(raw.servicio);
  if (servicio.length < 3 || servicio.length > 200) errors.push('El servicio o tema debe tener entre 3 y 200 caracteres.');
  const publicoObjetivo = text(raw.publicoObjetivo);
  if (publicoObjetivo.length < 3 || publicoObjetivo.length > 200) errors.push('El público objetivo debe tener entre 3 y 200 caracteres.');
  const rawChannels = Array.isArray(raw.canales) ? raw.canales : raw.canales ? [raw.canales] : [];
  const canales = [...new Set(rawChannels.map((c) => text(c).toLowerCase()))];
  if (canales.length === 0 || !canales.every((c): c is ChannelCode => (CHANNELS as readonly string[]).includes(c))) errors.push('Elija al menos un canal válido (Instagram, LinkedIn o Facebook).');
  const idioma = text(raw.idioma) || 'es';
  if (!(LANGUAGES as readonly string[]).includes(idioma)) errors.push('El idioma debe ser es o en.');
  const n = Number(text(raw.cantidadPublicaciones));
  if (!Number.isInteger(n) || n < 1 || n > MAX_PUBLICATIONS) errors.push(`La cantidad de publicaciones debe ser un entero entre 1 y ${MAX_PUBLICATIONS}.`);
  const indicaciones = text(raw.indicaciones);
  if (indicaciones.length > 1000) errors.push('Las indicaciones no pueden superar 1000 caracteres.');
  const startsOn = text(raw.startsOn) || null;
  const endsOn = text(raw.endsOn) || null;
  if (startsOn && !isDate(startsOn)) errors.push('La fecha de inicio no es válida.');
  if (endsOn && !isDate(endsOn)) errors.push('La fecha de fin no es válida.');
  if (startsOn && endsOn && isDate(startsOn) && isDate(endsOn) && endsOn < startsOn) errors.push('La fecha de fin no puede ser anterior a la de inicio.');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: { name, objective, startsOn, endsOn, brief: { servicio, publicoObjetivo, canales: canales as ChannelCode[], idioma: idioma as 'es' | 'en', cantidadPublicaciones: n, indicaciones } },
  };
}
