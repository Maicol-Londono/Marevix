import Link from 'next/link';
import { HelpTip } from '@/components/help';
import { CampaignBadge, PageHeader } from '@/components/ui';
import { CAMPAIGN_LABEL, formatDay, parseCampaignFilter, type CampaignStatus } from '@/demo/data';
import { canEditPlan, listCampaigns } from '@/server/services/campaigns';
import { requireCompany } from '@/server/session';

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { viewer, company } = await requireCompany();
  const { estado } = await searchParams;
  const filter = parseCampaignFilter(estado);
  const list = await listCampaigns(viewer, company, filter ?? undefined);
  return (
    <>
      <PageHeader title="Campañas" help="campanas" subtitle="Campañas reales de la empresa, guardadas en PostgreSQL.">
        {canEditPlan(company.roleKey) ? <Link href="/campanas/nueva" className="btn btn-primary">Nueva campaña</Link> : null}
      </PageHeader>
      <div className="filters" role="group" aria-label="Filtrar campañas por estado">
        <Link href="/campanas" className={`filter${filter ? '' : ' on'}`} aria-current={filter ? undefined : 'true'}>Todas</Link>
        {(Object.keys(CAMPAIGN_LABEL) as CampaignStatus[]).map((s) => (
          <Link key={s} href={`/campanas?estado=${s}`} className={`filter${filter === s ? ' on' : ''}`} aria-current={filter === s ? 'true' : undefined}>{CAMPAIGN_LABEL[s]}</Link>
        ))}
      </div>
      <div className="card table-card has-help"><div className="table-help"><HelpTip id="campanas.tabla" /></div>
        <div className="table-scroll"><table className="table">
          <thead><tr><th>Campaña</th><th>Estado</th><th>Periodo</th><th>Publicaciones pedidas</th><th>Creada por</th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/campanas/${c.id}`}><strong>{c.name}</strong></Link><div className="muted small">{c.objective}</div></td>
                <td><CampaignBadge status={c.status} /></td>
                <td>{c.startsOn ? `${formatDay(c.startsOn)} – ${c.endsOn ? formatDay(c.endsOn) : '…'}` : '—'}</td>
                <td>{c.brief.cantidadPublicaciones ?? '—'}</td>
                <td>{c.createdByName ?? '—'}</td>
              </tr>
            ))}
            {list.length === 0 ? <tr><td colSpan={5} className="muted">Todavía no hay campañas{filter ? ' en este estado' : ''}.</td></tr> : null}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
