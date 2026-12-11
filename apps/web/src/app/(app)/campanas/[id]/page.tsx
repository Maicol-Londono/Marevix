import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CardHead } from '@/components/help';
import { CampaignBadge, PageHeader } from '@/components/ui';
import { formatDay } from '@/demo/data';
import { getCampaign } from '@/server/services/campaigns';
import { requireCompany } from '@/server/session';

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { viewer, company } = await requireCompany();
  const { id } = await params;
  const c = await getCampaign(viewer, company, id);
  if (!c) notFound();
  const b = c.brief;
  return (
    <>
      <p className="crumb"><Link href="/campanas">← Campañas</Link></p>
      <PageHeader title={c.name} {...(c.objective ? { subtitle: c.objective } : {})} help="campanas.detalle"><CampaignBadge status={c.status} /></PageHeader>
      <p className="muted">Periodo: {c.startsOn ? `${formatDay(c.startsOn)} – ${c.endsOn ? formatDay(c.endsOn) : '…'}` : 'sin fechas'} · Creada por {c.createdByName ?? '—'}</p>
      <section className="card real">
        <CardHead title="Brief de generación" help="campanas.brief"><span className="pill-real">PostgreSQL</span></CardHead>
        <dl className="kv">
          <div><dt>Servicio o tema</dt><dd>{b.servicio ?? '—'}</dd></div>
          <div><dt>Público objetivo</dt><dd>{b.publicoObjetivo ?? '—'}</dd></div>
          <div><dt>Canales</dt><dd>{b.canales?.join(', ') ?? '—'}</dd></div>
          <div><dt>Idioma</dt><dd>{b.idioma ?? '—'}</dd></div>
          <div><dt>Publicaciones pedidas</dt><dd>{b.cantidadPublicaciones ?? '—'}</dd></div>
          <div><dt>Indicaciones</dt><dd>{b.indicaciones || '—'}</dd></div>
        </dl>
      </section>
    </>
  );
}
