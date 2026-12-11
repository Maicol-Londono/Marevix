'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Brand } from '@/components/brand';

/**
 * Marco de la aplicación. En escritorio el menú es una columna fija; en pantallas de hasta 1000 px
 * pasa a ser un panel lateral que se abre con el botón de las tres rayas (ver globals.css).
 * El panel se cierra al navegar, con Escape, al tocar el fondo oscuro, con el botón ✕ y si la
 * ventana se agranda. Mientras está abierto, el resto de la página queda inactivo (inert).
 */
export function AppShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const path = usePathname();
  // Se guarda la ruta en la que se abrió: al cambiar de ruta deja de coincidir y el panel se cierra solo.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) closeRef.current?.focus();
    else if (wasOpen.current) toggleRef.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenAt(null); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1001px)');
    const onChange = () => { if (mq.matches) setOpenAt(null); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return (
    <div className={`shell${open ? ' nav-open' : ''}`}>
      <header className="topbar" inert={open}>
        <button ref={toggleRef} type="button" className="menu-btn" aria-label="Abrir menú" aria-expanded={open} aria-controls="menu-principal" onClick={() => setOpenAt(path)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <Brand />
      </header>
      <div className="backdrop" onClick={() => setOpenAt(null)} aria-hidden="true" />
      <aside id="menu-principal" className="sidebar" aria-label="Menú" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpenAt(null); }}>
        <button ref={closeRef} type="button" className="drawer-close" aria-label="Cerrar menú" onClick={() => setOpenAt(null)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {sidebar}
      </aside>
      <main className="content" inert={open}>{children}</main>
    </div>
  );
}
