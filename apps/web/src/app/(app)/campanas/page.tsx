import Link from 'next/link';
import { HelpTip } from '@/components/help';
import { CampaignBadge, DemoBanner, PageHeader, PendingButton } from '@/components/ui';
import { adaptationsOf, CAMPAIGN_LABEL, campaigns, formatDay, itemsOf, parseCampaignFilter, type CampaignStatus } from '@/demo/data';
import { requireCompany } from '@/server/session';

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  await requireCompany();
  const { estado } = await searchParams;
  const filter = parseCampaignFilter(estado);
  const list = filter ? campaigns.filter((c) => c.status === filter) : campaigns;
  return (
    <>
      <PageHeader title="Campañas" help="campanas" subtitle="Cada campaña se organiza en semanas de lunes a domingo.">
        <PendingButton tone="primary">Nueva campaña</PendingButton>
      </PageHeader>
      <DemoBanner what="Las campañas mostradas son de ejemplo." />
      <div className="filters" role="group" aria-label="Filtrar campañas por estado">
        <Link href="/campanas" className={`filter${filter ? '' : ' on'}`} aria-current={filter ? undefined : 'true'}>Todas</Link>
        {(Object.keys(CAMPAIGN_LABEL) as CampaignStatus[]).map((s) => (
          <Link key={s} href={`/campanas?estado=${s}`} className={`filter${filter === s ? ' on' : ''}`} aria-current={filter === s ? 'true' : undefined}>{CAMPAIGN_LABEL[s]}</Link>
        ))}
      </div>
      <div className="card table-card has-help"><div className="table-help"><HelpTip id="campanas.tabla" /></div>
        <div className="table-scroll"><table className="table">
          <thead><tr><th>Campaña</th><th>Estado</th><th>Periodo</th><th>Semanas</th><th>Piezas</th><th>Adaptaciones aprobadas</th></tr></thead>
          <tbody>
            {list.map((c) => {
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
            {list.length === 0 ? <tr><td colSpan={6} className="muted">No hay campañas en este estado.</td></tr> : null}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
