import { PageHeader } from '@/components/ui';
import { requireViewer } from '@/server/session';

export default async function NoCompanyPage() {
  await requireViewer();
  return (
    <>
      <PageHeader title="Sin empresa asignada" />
      <div className="card"><p>Su cuenta está activa, pero todavía no tiene una membresía activa en ninguna empresa. Solicite al administrador de la plataforma que le asigne una.</p></div>
    </>
  );
}
