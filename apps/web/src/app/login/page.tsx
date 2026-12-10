import { redirect } from 'next/navigation';
import { Brand, BrandMark } from '@/components/brand';
import { getViewer } from '@/server/session';
import { LoginForm } from './form';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await getViewer()) redirect('/');
  return (
    <main className="login">
      <section className="login-hero">
        <BrandMark size={44} />
        <h1>MAREVIX</h1>
        <p>Genere, revise y apruebe el contenido de sus redes sociales en un solo lugar, con trazabilidad por empresa.</p>
        <ul>
          <li>Una pieza conceptual por día, adaptada a cada canal</li>
          <li>Revisión y aprobación por versión</li>
          <li>Cada empresa ve únicamente lo suyo</li>
        </ul>
      </section>
      <section className="login-panel">
        <div className="login-card">
          <Brand />
          <h2>Iniciar sesión</h2>
          <p className="muted">El acceso es solo por invitación. No existe registro público.</p>
          <LoginForm />
          <p className="small muted">¿No tiene acceso? Solicítelo al administrador de su empresa.</p>
        </div>
      </section>
    </main>
  );
}
