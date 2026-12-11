import type { ReactNode } from 'react';
import { Brand } from '@/components/brand';
import { AppShell } from '@/components/shell';
import { Nav } from '@/components/nav';
import { HelpTip } from '@/components/help';
import { signOutAction } from '@/app/login/actions';
import { requireViewer } from '@/server/session';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  return (
    <AppShell
      sidebar={(
        <>
          <Brand />
          <div className="company">
            <div className="company-head"><span className="company-label">Empresa activa</span><HelpTip id="empresa-activa" dark /></div>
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
        </>
      )}
    >
      {children}
    </AppShell>
  );
}
