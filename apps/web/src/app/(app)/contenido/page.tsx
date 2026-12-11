import Link from 'next/link';
import { CardHead } from '@/components/help';
import { DemoBanner, PageHeader, PendingButton, ReviewBadge } from '@/components/ui';
import { adaptations, adaptationsOf, campaignById, DAYS, items, parseReviewFilter, REVIEW_CORRECTIONS, REVIEW_LABEL, REVIEW_PENDING, sameSet, type ReviewStatus, formatDay } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireCompany();
  const { estado } = await searchParams;
  const selected = parseReviewFilter(estado);
  const list = selected.length ? adaptations.filter((a) => selected.includes(a.status)) : adaptations;
  const groups: { label: string; statuses: ReviewStatus[] }[] = [
    { label: 'Por revisar', statuses: REVIEW_PENDING },
    { label: 'Con correcciones', statuses: REVIEW_CORRECTIONS },
  ];
  const hrefOf = (st: ReviewStatus[]) => `/contenido?estado=${st.join(',')}#adaptaciones`;
  return (
    <>
      <PageHeader title="Contenido" help="contenido" subtitle="La pieza conceptual es la idea del día; lo que se revisa y se aprueba es su adaptación a cada canal.">
        <PendingButton tone="primary">Generar contenido con IA</PendingButton>
      </PageHeader>
      <DemoBanner what="Las piezas, adaptaciones y versiones son de ejemplo. El botón de generación no existe todavía: no se genera nada con IA." />

      <section className="card">
        <CardHead title="Piezas conceptuales" help="contenido.piezas" />
        <p className="muted small">Una por día y semana. No se aprueban directamente.</p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Pieza</th><th>Campaña</th><th>Día</th><th>Adaptaciones</th></tr></thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <td><strong>{i.title}</strong><div className="muted small">{i.concept}</div></td>
                  <td>{campaignById(i.campaignId)?.name}</td>
                  <td>{DAYS[i.day]} · sem. {formatDay(i.weekStart)}</td>
                  <td>{adaptationsOf(i.id).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" id="adaptaciones">
        <CardHead title="Adaptaciones por canal" help="contenido.adaptaciones" />
        <div className="filters">
          <Link href="/contenido#adaptaciones" className={`filter${selected.length ? '' : ' on'}`} aria-current={selected.length ? undefined : 'true'}>Todas</Link>
          {groups.map((g) => (
            <Link key={g.label} href={hrefOf(g.statuses)} className={`filter${sameSet(selected, g.statuses) ? ' on' : ''}`} aria-current={sameSet(selected, g.statuses) ? 'true' : undefined}>{g.label}</Link>
          ))}
          {(Object.keys(REVIEW_LABEL) as ReviewStatus[]).map((s) => (
            <Link key={s} href={hrefOf([s])} className={`filter${sameSet(selected, [s]) ? ' on' : ''}`} aria-current={sameSet(selected, [s]) ? 'true' : undefined}>{REVIEW_LABEL[s]}</Link>
          ))}
        </div>
        <p className="muted small" aria-live="polite">Mostrando {list.length} de {adaptations.length} adaptaciones.</p>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Pieza</th><th>Canal</th><th>Versión actual</th><th>Revisión</th><th>Aprobación</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td><Link href={`/contenido/${a.id}`}>{items.find((i) => i.id === a.itemId)?.title}</Link></td>
                  <td>{a.channel}</td>
                  <td>v{a.currentVersion}</td>
                  <td><ReviewBadge status={a.status} /></td>
                  <td>{a.approvedVersion ? `Aprobada v${a.approvedVersion}` : <span className="muted">Sin aprobar</span>}</td>
                </tr>
              ))}
              {list.length === 0 ? <tr><td colSpan={5} className="muted">No hay adaptaciones en este estado.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
