import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { Nav } from '@/components/nav';
import { signOutAction } from '@/app/login/actions';
import { requireViewer } from '@/server/session';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <div className="company">
          <span className="company-label">Empresa activa</span>
          <strong>{viewer.company?.name ?? 'Sin empresa asignada'}</strong>
        </div>
        <Nav />
        <div className="sidebar-foot">
          <div className="user">
            <span className="avatar" aria-hidden="true">{viewer.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{viewer.name}</strong><br /><span className="small muted">{viewer.email}</span></span>
          </div>
          <form action={signOutAction}><button type="submit" className="btn btn-ghost btn-block">Cerrar sesión</button></form>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
