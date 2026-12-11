import Link from 'next/link';
import { DemoBanner, PageHeader, StackedBar, StatCard, ReviewBadge } from '@/components/ui';
import { CardHead } from '@/components/help';
import { adaptations, campaigns, contentHref, DAYS, itemById, items, REVIEW_CORRECTIONS, REVIEW_LABEL, REVIEW_PENDING, statusCounts, weekRange } from '@/demo/data';
import { requireCompany } from '@/server/session';
import { dbReady } from '@/server/db';

export default async function DashboardPage() {
  const { viewer, company } = await requireCompany();
  // Datos REALES: conteos de la empresa activa leidos con withTenant (RLS). No hay datos de prueba en PostgreSQL.
  const db = await dbReady();
  const real = await db.withTenant({ clientId: company.id, userId: viewer.userId }, async (tx) => ({
    campaigns: await tx.campaign.count(),
    batches: await tx.contentBatch.count(),
  }));
  const counts = statusCounts(adaptations);
  const activeCampaigns = campaigns.filter((c) => c.status === 'ACTIVE').length;
  const week = '2026-12-14';
  const weekItems = items.filter((i) => i.weekStart === week);
  const pending = adaptations.filter((a) => a.status === 'PENDING_REVIEW' || a.status === 'POST_CORRECTION_REVIEW').slice(0, 4);

  return (
    <>
      <PageHeader title="Dashboard" help="dashboard" subtitle={`Resumen de ${company.name}`} />
      <DemoBanner what="Los indicadores, la semana y la cola de revisión son de ejemplo." />

      <section className="grid-4">
        <StatCard label="Campañas activas" help="dashboard.campanas-activas" href="/campanas?estado=ACTIVE" value={activeCampaigns} hint="de ejemplo" />
        <StatCard label="Adaptaciones por revisar" help="dashboard.por-revisar" href={contentHref(REVIEW_PENDING)} value={counts.PENDING_REVIEW + counts.POST_CORRECTION_REVIEW} hint="de ejemplo" tone="accent-amber" />
        <StatCard label="Aprobadas" help="dashboard.aprobadas" href={contentHref(['APPROVED'])} value={counts.APPROVED} hint="aprobado no significa publicado" tone="accent-green" />
        <StatCard label="Con correcciones" help="dashboard.correcciones" href={contentHref(REVIEW_CORRECTIONS)} value={counts.CHANGES_REQUESTED + counts.IN_CORRECTION} hint="de ejemplo" tone="accent-red" />
      </section>

      <section className="grid-2">
        <div className="card">
          <CardHead title="Estado de las adaptaciones" help="dashboard.estado" />
          <StackedBar parts={[
            { label: REVIEW_LABEL.PENDING_REVIEW, value: counts.PENDING_REVIEW, className: 'seg-amber', href: contentHref(['PENDING_REVIEW']) },
            { label: REVIEW_LABEL.APPROVED, value: counts.APPROVED, className: 'seg-green', href: contentHref(['APPROVED']) },
            { label: REVIEW_LABEL.CHANGES_REQUESTED, value: counts.CHANGES_REQUESTED, className: 'seg-red', href: contentHref(['CHANGES_REQUESTED']) },
            { label: REVIEW_LABEL.IN_CORRECTION, value: counts.IN_CORRECTION, className: 'seg-orange', href: contentHref(['IN_CORRECTION']) },
            { label: REVIEW_LABEL.POST_CORRECTION_REVIEW, value: counts.POST_CORRECTION_REVIEW, className: 'seg-blue', href: contentHref(['POST_CORRECTION_REVIEW']) },
          ]} />
        </div>
        <div className="card">
          <CardHead title={`Semana ${weekRange(week)}`} help="dashboard.semana" />
          <div className="week">
            {DAYS.map((d, idx) => {
              const it = weekItems.find((i) => i.day === idx);
              return (
                <div key={d} className={`day${it ? ' has' : ''}`}>
                  <span className="day-name">{d}</span>
                  {it ? <Link href={`/contenido?pieza=${it.id}`}>{it.title}</Link> : <span className="muted small">—</span>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid-2">
        <div className="card">
          <CardHead title="Cola de revisión" help="dashboard.cola" />
          <ul className="list">
            {pending.map((a) => (
              <li key={a.id}>
                <Link href={`/contenido/${a.id}`}>{itemById(a.itemId)?.title ?? 'Pieza'} · {a.channel}</Link>
                <ReviewBadge status={a.status} />
              </li>
            ))}
          </ul>
          <Link href="/aprobaciones" className="link-more">Ver aprobaciones →</Link>
        </div>
        <div className="card real">
          <CardHead title="Base de datos real" help="dashboard.real"><span className="pill-real">PostgreSQL</span></CardHead>
          <p className="muted small">Lectura real con aislamiento por empresa (RLS), usando solo el rol de aplicación.</p>
          <dl className="kv">
            <div><dt>Empresa activa</dt><dd>{company.name}</dd></div>
            <div><dt>Su rol</dt><dd>{company.roleKey}</dd></div>
            <div><dt>Campañas registradas</dt><dd>{real.campaigns}</dd></div>
            <div><dt>Lotes semanales registrados</dt><dd>{real.batches}</dd></div>
          </dl>
          <p className="muted small">Todavía no hay servicios para crear campañas reales; por eso los conteos reales están en cero.</p>
        </div>
      </section>
    </>
  );
}
