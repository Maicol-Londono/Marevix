import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CardHead } from '@/components/help';
import { DemoBanner, PageHeader, PendingButton, ReviewBadge } from '@/components/ui';
import { adaptationById, campaignById, itemById } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function AdaptationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireCompany();
  const { id } = await params;
  const a = adaptationById(id);
  if (!a) notFound();
  const item = itemById(a.itemId);
  const campaign = item ? campaignById(item.campaignId) : undefined;
  const reviewable = a.status === 'PENDING_REVIEW' || a.status === 'POST_CORRECTION_REVIEW';
  return (
    <>
      <p className="crumb"><Link href="/contenido">← Contenido</Link></p>
      <PageHeader title={`${item?.title ?? 'Pieza'} · ${a.channel}`} subtitle={campaign?.name ?? ''} help="contenido.detalle">
        <ReviewBadge status={a.status} />
      </PageHeader>
      <DemoBanner what="Esta adaptación y sus versiones son de ejemplo." />

      <div className="grid-2 wide-left">
        <section className="card">
          <CardHead title="Pieza conceptual y versión actual" help="contenido.detalle.pieza" />
          <p>{item?.concept}</p>
          <h3 className="subhead">Versión actual (v{a.currentVersion})</h3>
          <blockquote>{a.versions.find((v) => v.no === a.currentVersion)?.copy}</blockquote>
          <div className="media-ph" aria-label="Espacio para la imagen de la adaptación">Imagen de la adaptación: pendiente</div>
        </section>

        <aside className="card">
          <CardHead title="Revisión y aprobación" help="contenido.detalle.revision" />
          <p className="muted small">Aprobar y publicar son cosas distintas: una adaptación aprobada todavía no está publicada. El autor de una versión no puede aprobarla.</p>
          <div className="actions">
            <PendingButton tone="primary">Aprobar esta versión</PendingButton>
            <PendingButton tone="danger">Solicitar corrección</PendingButton>
          </div>
          {!reviewable ? <p className="muted small">En el estado actual no hay una decisión de revisión disponible.</p> : null}
          {a.approvedVersion ? <p className="ok-note">Aprobada la versión v{a.approvedVersion} por {a.approvedBy} (ejemplo).</p> : null}
          <p className="small"><b>Publicación:</b> no programada. <span className="muted">(La publicación en redes no existe todavía.)</span></p>
        </aside>
      </div>

      <section className="card">
        <CardHead title="Versiones" help="contenido.detalle.versiones" />
        <ol className="timeline">
          {[...a.versions].reverse().map((v) => (
            <li key={v.no} className={v.no === a.currentVersion ? 'current' : ''}>
              <div className="tl-head"><strong>v{v.no}</strong> {v.no === a.currentVersion ? <span className="badge tone-blue">Actual</span> : null} {v.no === a.approvedVersion ? <span className="badge tone-green">Aprobada</span> : null}
                <span className="muted small"> · {v.author} · {v.at}</span></div>
              <p>{v.copy}</p>
              {v.note ? <p className="muted small">{v.note}</p> : null}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
