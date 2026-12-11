import Link from 'next/link';
import { CardHead } from '@/components/help';
import { DemoBanner, PageHeader, PendingButton, ReviewBadge } from '@/components/ui';
import { adaptations, itemById } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function ApprovalsPage() {
  await requireCompany();
  const queue = adaptations.filter((a) => a.status === 'PENDING_REVIEW' || a.status === 'POST_CORRECTION_REVIEW');
  const done = adaptations.filter((a) => a.status === 'APPROVED');
  return (
    <>
      <PageHeader title="Aprobaciones" help="aprobaciones" subtitle="La aprobación es una decisión humana sobre una versión exacta de una adaptación." />
      <DemoBanner what="La cola y el historial son de ejemplo. Ninguna decisión se registra." />
      <section className="card">
        <CardHead title="Pendientes de decisión" help="aprobaciones.pendientes"><span className="count">{queue.length}</span></CardHead>
        <ul className="list">
          {queue.map((a) => (
            <li key={a.id}>
              <div><Link href={`/contenido/${a.id}`}><strong>{itemById(a.itemId)?.title}</strong></Link> · {a.channel} · v{a.currentVersion} <ReviewBadge status={a.status} /></div>
              <div className="row-actions"><PendingButton tone="primary">Aprobar</PendingButton><PendingButton tone="danger">Solicitar corrección</PendingButton></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <CardHead title="Historial de aprobaciones (ejemplo)" help="aprobaciones.historial"><span className="count">{done.length}</span></CardHead>
        <ul className="list">
          {done.map((a) => (
            <li key={a.id}><div><Link href={`/contenido/${a.id}`}>{itemById(a.itemId)?.title}</Link> · {a.channel} · aprobada v{a.approvedVersion}</div><span className="muted small">{a.approvedBy}</span></li>
          ))}
        </ul>
      </section>
    </>
  );
}
