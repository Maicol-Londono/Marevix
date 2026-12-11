// DATOS DE DEMOSTRACION. Viven en codigo, NO en PostgreSQL, y se muestran siempre con la advertencia "Datos de demostracion".
// No representan contenido real, ni generacion de IA, ni aprobaciones ni publicaciones realizadas.
// Las etiquetas de estado salen de los tipos del esquema (review_status, campaign_status); no se inventan reglas de negocio.

export type ReviewStatus = 'PENDING_REVIEW' | 'APPROVED' | 'CHANGES_REQUESTED' | 'IN_CORRECTION' | 'POST_CORRECTION_REVIEW';
export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'CLOSED';

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  PENDING_REVIEW: 'Pendiente de revisión',
  APPROVED: 'Aprobado',
  CHANGES_REQUESTED: 'Corrección solicitada',
  IN_CORRECTION: 'En corrección',
  POST_CORRECTION_REVIEW: 'Revisión posterior a corrección',
};
export const CAMPAIGN_LABEL: Record<CampaignStatus, string> = { DRAFT: 'Borrador', ACTIVE: 'Activa', CLOSED: 'Cerrada' };

export interface DemoVersion { no: number; author: string; kind: 'USER' | 'AI'; at: string; copy: string; note?: string }
export interface DemoAdaptation { id: string; itemId: string; channel: string; status: ReviewStatus; currentVersion: number; versions: DemoVersion[]; approvedVersion?: number; approvedBy?: string }
export interface DemoItem { id: string; campaignId: string; weekStart: string; day: number; title: string; concept: string }
export interface DemoCampaign { id: string; name: string; objective: string; status: CampaignStatus; startsOn: string; endsOn: string; weeks: string[] }

export const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

export const campaigns: DemoCampaign[] = [
  { id: 'c1', name: 'Campaña de ejemplo A', objective: 'Dar a conocer los servicios principales de la empresa.', status: 'ACTIVE', startsOn: '2026-12-07', endsOn: '2026-12-27', weeks: ['2026-12-07', '2026-12-14', '2026-12-21'] },
  { id: 'c2', name: 'Campaña de ejemplo B', objective: 'Reforzar la comunidad con contenido educativo.', status: 'ACTIVE', startsOn: '2026-12-14', endsOn: '2026-12-20', weeks: ['2026-12-14'] },
  { id: 'c3', name: 'Campaña de ejemplo C', objective: 'Preparar el calendario del próximo mes.', status: 'DRAFT', startsOn: '2027-01-04', endsOn: '2027-01-17', weeks: [] },
  { id: 'c4', name: 'Campaña de ejemplo D', objective: 'Campaña anterior, ya cerrada.', status: 'CLOSED', startsOn: '2026-11-02', endsOn: '2026-11-15', weeks: ['2026-11-02', '2026-11-09'] },
];

export const items: DemoItem[] = [
  { id: 'i1', campaignId: 'c1', weekStart: '2026-12-07', day: 0, title: 'Presentación del servicio principal', concept: 'Idea del día: explicar en pocas palabras qué hace la empresa y para quién.' },
  { id: 'i2', campaignId: 'c1', weekStart: '2026-12-07', day: 2, title: 'Preguntas frecuentes de clientes', concept: 'Idea del día: responder la duda más común con un ejemplo concreto.' },
  { id: 'i3', campaignId: 'c1', weekStart: '2026-12-07', day: 4, title: 'Un vistazo al equipo', concept: 'Idea del día: mostrar el trabajo detrás del servicio.' },
  { id: 'i4', campaignId: 'c1', weekStart: '2026-12-14', day: 1, title: 'Consejo práctico de la semana', concept: 'Idea del día: un consejo accionable relacionado con el servicio.' },
  { id: 'i5', campaignId: 'c1', weekStart: '2026-12-14', day: 3, title: 'Resultados y aprendizajes', concept: 'Idea del día: compartir un aprendizaje reciente.' },
  { id: 'i6', campaignId: 'c2', weekStart: '2026-12-14', day: 0, title: 'Guía rápida para empezar', concept: 'Idea del día: pasos simples para comenzar a usar el servicio.' },
  { id: 'i7', campaignId: 'c2', weekStart: '2026-12-14', day: 4, title: 'Mitos y verdades', concept: 'Idea del día: desmentir una creencia común del sector.' },
];

const v = (no: number, author: string, kind: 'USER' | 'AI', at: string, copy: string, note?: string): DemoVersion => (note ? { no, author, kind, at, copy, note } : { no, author, kind, at, copy });

export const adaptations: DemoAdaptation[] = [
  { id: 'a1', itemId: 'i1', channel: 'Instagram', status: 'APPROVED', currentVersion: 1, approvedVersion: 1, approvedBy: 'Persona aprobadora (demo)', versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-04', 'Texto de ejemplo para Instagram: presentación breve del servicio principal.')] },
  { id: 'a2', itemId: 'i1', channel: 'Facebook', status: 'APPROVED', currentVersion: 1, approvedVersion: 1, approvedBy: 'Persona aprobadora (demo)', versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-04', 'Texto de ejemplo para Facebook: presentación del servicio con más contexto.')] },
  { id: 'a3', itemId: 'i2', channel: 'Instagram', status: 'PENDING_REVIEW', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-05', 'Texto de ejemplo: la pregunta frecuente y su respuesta en tres líneas.')] },
  { id: 'a4', itemId: 'i2', channel: 'LinkedIn', status: 'CHANGES_REQUESTED', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-05', 'Texto de ejemplo para LinkedIn con tono formal.', 'Revisión: se pide un tono menos técnico.')] },
  { id: 'a5', itemId: 'i3', channel: 'Instagram', status: 'IN_CORRECTION', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-06', 'Texto de ejemplo: presentación del equipo.', 'Revisión: falta mencionar al equipo completo.')] },
  { id: 'a6', itemId: 'i3', channel: 'Facebook', status: 'POST_CORRECTION_REVIEW', currentVersion: 2, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-06', 'Primera versión de ejemplo.', 'Revisión: se pide más detalle.'), v(2, 'Redactor (demo)', 'USER', '2026-12-07', 'Segunda versión de ejemplo, con más detalle.')] },
  { id: 'a7', itemId: 'i4', channel: 'Instagram', status: 'PENDING_REVIEW', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-08', 'Texto de ejemplo del consejo de la semana.')] },
  { id: 'a8', itemId: 'i5', channel: 'LinkedIn', status: 'PENDING_REVIEW', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-08', 'Texto de ejemplo: aprendizaje reciente.')] },
  { id: 'a9', itemId: 'i6', channel: 'Instagram', status: 'APPROVED', currentVersion: 2, approvedVersion: 2, approvedBy: 'Persona aprobadora (demo)', versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-03', 'Primera versión de ejemplo.', 'Revisión: se pide simplificar los pasos.'), v(2, 'Redactor (demo)', 'USER', '2026-12-04', 'Versión corregida de ejemplo con pasos simples.')] },
  { id: 'a10', itemId: 'i7', channel: 'Facebook', status: 'PENDING_REVIEW', currentVersion: 1, versions: [v(1, 'Redactor (demo)', 'USER', '2026-12-09', 'Texto de ejemplo: mitos y verdades.')] },
];

export const campaignById = (id: string) => campaigns.find((c) => c.id === id);
export const itemsOf = (campaignId: string) => items.filter((i) => i.campaignId === campaignId);
export const adaptationsOf = (itemId: string) => adaptations.filter((a) => a.itemId === itemId);
export const adaptationById = (id: string) => adaptations.find((a) => a.id === id);
export const itemById = (id: string) => items.find((i) => i.id === id);

export function statusCounts(list: DemoAdaptation[]): Record<ReviewStatus, number> {
  const out: Record<ReviewStatus, number> = { PENDING_REVIEW: 0, APPROVED: 0, CHANGES_REQUESTED: 0, IN_CORRECTION: 0, POST_CORRECTION_REVIEW: 0 };
  for (const a of list) out[a.status] += 1;
  return out;
}

export function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)));
}
export function weekRange(weekStart: string): string {
  const [y, m, d] = weekStart.split('-').map(Number);
  const end = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + 6));
  return `${formatDay(weekStart)} – ${new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' }).format(end)}`;
}

/** Grupos de estados que el Dashboard enlaza como un solo filtro de Contenido. */
export const REVIEW_PENDING: ReviewStatus[] = ['PENDING_REVIEW', 'POST_CORRECTION_REVIEW'];
export const REVIEW_CORRECTIONS: ReviewStatus[] = ['CHANGES_REQUESTED', 'IN_CORRECTION'];

/** Enlace a la lista de adaptaciones de Contenido filtrada por uno o varios estados (separados por coma). */
export function contentHref(statuses: ReviewStatus[]): string {
  return `/contenido?estado=${statuses.join(',')}#adaptaciones`;
}

/** Lee el parametro ?estado= (uno o varios estados separados por coma). Ignora valores desconocidos. */
export function parseReviewFilter(raw?: string): ReviewStatus[] {
  const valid = Object.keys(REVIEW_LABEL) as ReviewStatus[];
  const out: ReviewStatus[] = [];
  for (const part of (raw ?? '').split(',')) {
    const s = valid.find((v) => v === part.trim());
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}
export const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Lee el parametro ?estado= de Campañas (un estado). */
export function parseCampaignFilter(raw?: string): CampaignStatus | undefined {
  return (Object.keys(CAMPAIGN_LABEL) as CampaignStatus[]).find((s) => s === raw);
}
