'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS = [
  { href: '/', label: 'Dashboard', icon: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10' },
  { href: '/campanas', label: 'Campañas', icon: 'M4 5h16M4 12h16M4 19h10' },
  { href: '/contenido', label: 'Contenido', icon: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5' },
  { href: '/aprobaciones', label: 'Aprobaciones', icon: 'M5 13l4 4L19 7' },
  { href: '/configuracion', label: 'Configuración', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3' },
  { href: '/guia', label: 'Guía de usuario', icon: 'M5 4h10a4 4 0 014 4v12H9a4 4 0 01-4-4V4zM9 8h6M9 12h6' },
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Navegación principal">
      {ITEMS.map((it) => {
        const active = it.href === '/' ? path === '/' : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} className={`nav-item${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={it.icon} /></svg>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
