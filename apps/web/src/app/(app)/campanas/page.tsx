import Link from 'next/link';
import { CampaignBadge, DemoBanner, PageHeader, PendingButton } from '@/components/ui';
import { adaptationsOf, campaigns, formatDay, itemsOf } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function CampaignsPage() {
  await requireCompany();
  return (
    <>
      <PageHeader title="Campañas" subtitle="Cada campaña se organiza en semanas de lunes a domingo.">
        <PendingButton tone="primary">Nueva campaña</PendingButton>
      </PageHeader>
      <DemoBanner what="Las campañas mostradas son de ejemplo." />
      <div className="card table-card">
        <table className="table">
          <thead><tr><th>Campaña</th><th>Estado</th><th>Periodo</th><th>Semanas</th><th>Piezas</th><th>Adaptaciones aprobadas</th></tr></thead>
          <tbody>
            {campaigns.map((c) => {
              const its = itemsOf(c.id);
              const ads = its.flatMap((i) => adaptationsOf(i.id));
              const ok = ads.filter((a) => a.status === 'APPROVED').length;
              return (
                <tr key={c.id}>
                  <td><Link href={`/campanas/${c.id}`}><strong>{c.name}</strong></Link><div className="muted small">{c.objective}</div></td>
                  <td><CampaignBadge status={c.status} /></td>
                  <td>{formatDay(c.startsOn)} – {formatDay(c.endsOn)}</td>
                  <td>{c.weeks.length}</td>
                  <td>{its.length}</td>
                  <td>{ads.length ? `${ok} de ${ads.length}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
