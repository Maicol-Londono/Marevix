import { PageHeader, PendingButton } from '@/components/ui';
import { CardHead } from '@/components/help';
import { dbReady } from '@/server/db';
import { requireCompany } from '@/server/session';

export default async function SettingsPage() {
  const { viewer, company } = await requireCompany();
  const db = await dbReady();
  const info = await db.withTenant({ clientId: company.id, userId: viewer.userId }, async (tx) => {
    const c = await tx.client.findUnique({ where: { id: company.id }, select: { slug: true, tradeName: true, legalName: true, timezone: true, status: true } });
    return c;
  });
  return (
    <>
      <PageHeader title="Configuración" help="configuracion" subtitle="Vista inicial de solo lectura. Aún no hay funciones administrativas." />
      <div className="grid-2">
        <section className="card real">
          <CardHead title="Empresa activa" help="configuracion.empresa"><span className="pill-real">PostgreSQL</span></CardHead>
          <dl className="kv">
            <div><dt>Nombre comercial</dt><dd>{info?.tradeName ?? company.name}</dd></div>
            <div><dt>Razón social</dt><dd>{info?.legalName ?? '—'}</dd></div>
            <div><dt>Identificador</dt><dd>{info?.slug ?? company.slug}</dd></div>
            <div><dt>Zona horaria</dt><dd>{info?.timezone ?? '—'}</dd></div>
            <div><dt>Estado</dt><dd>{info?.status ?? '—'}</dd></div>
          </dl>
        </section>
        <section className="card real">
          <CardHead title="Su cuenta" help="configuracion.cuenta"><span className="pill-real">PostgreSQL</span></CardHead>
          <dl className="kv">
            <div><dt>Nombre</dt><dd>{viewer.name}</dd></div>
            <div><dt>Correo</dt><dd>{viewer.email}</dd></div>
            <div><dt>Rol en la empresa</dt><dd>{company.roleKey}</dd></div>
          </dl>
        </section>
      </div>
      <section className="card">
        <CardHead title="Pendiente de autorización" help="configuracion.pendiente" />
        <p className="muted">Invitar usuarios, asignar roles, crear empresas y conectar canales sociales no están implementados y no se pueden hacer desde esta pantalla.</p>
        <div className="actions"><PendingButton>Invitar usuario</PendingButton><PendingButton>Conectar canal</PendingButton></div>
      </section>
    </>
  );
}
