import Link from 'next/link';
import { PageHeader } from '@/components/ui';
import { canEditPlan } from '@/server/services/campaigns';
import { requireCompany } from '@/server/session';
import { CampaignForm } from './form';

export default async function NewCampaignPage() {
  const { company } = await requireCompany();
  return (
    <>
      <p className="crumb"><Link href="/campanas">← Campañas</Link></p>
      <PageHeader title="Nueva campaña" help="campanas.nueva" subtitle="Se guarda en la base de datos. La generación con IA se solicita después, desde la campaña." />
      {canEditPlan(company.roleKey)
        ? <CampaignForm />
        : <div className="card empty">Su rol ({company.roleKey}) no permite crear campañas. Pida a un administrador o editor que la cree.</div>}
    </>
  );
}
