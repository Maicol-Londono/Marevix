import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CardHead } from '@/components/help';
import { CampaignBadge, DemoBanner, PageHeader, PendingButton, ReviewBadge } from '@/components/ui';
import { adaptationsOf, campaignById, DAYS, formatDay, itemsOf, weekRange } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireCompany();
  const { id } = await params;
  const c = campaignById(id);
  if (!c) notFound();
  const its = itemsOf(c.id);
  return (
    <>
      <p className="crumb"><Link href="/campanas">← Campañas</Link></p>
      <PageHeader title={c.name} subtitle={c.objective} help="campanas.detalle">
        <CampaignBadge status={c.status} />
        <PendingButton>Agregar semana</PendingButton>
      </PageHeader>
      <DemoBanner what="Esta campaña y sus semanas son de ejemplo." />
      <p className="muted">Periodo: {formatDay(c.startsOn)} – {formatDay(c.endsOn)}</p>
      {c.weeks.length === 0 ? <div className="card empty">Esta campaña todavía no tiene semanas planificadas.</div> : null}
      {c.weeks.map((w) => (
        <section key={w} className="card">
          <CardHead title={`Semana ${weekRange(w)}`} help="campanas.semana" />
          <div className="week week-lg">
            {DAYS.map((d, idx) => {
              const it = its.find((i) => i.weekStart === w && i.day === idx);
              return (
                <div key={d} className={`day${it ? ' has' : ''}`}>
                  <span className="day-name">{d}</span>
                  {it ? (
                    <>
                      <strong className="day-title">{it.title}</strong>
                      <div className="chips">
                        {adaptationsOf(it.id).map((a) => (
                          <Link key={a.id} href={`/contenido/${a.id}`} className="chip" title={a.channel}><span>{a.channel}</span><ReviewBadge status={a.status} /></Link>
                        ))}
                      </div>
                    </>
                  ) : <span className="muted small">Sin pieza</span>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
