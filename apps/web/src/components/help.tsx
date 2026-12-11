'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { HELP, type HelpId } from '@/help/catalog';

/**
 * Icono "?" con explicacion breve. Se abre al pasar el mouse, al enfocar con teclado o al hacer clic/tocar,
 * y se cierra con Escape o al hacer clic fuera. Muestra: que es, y como funciona.
 */
export function HelpTip({ id, align = 'right', dark = false }: { id: HelpId; align?: 'left' | 'right'; dark?: boolean }) {
  const entry = HELP[id] as { title: string; what: string; how?: string };
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  const open = pinned || hover;

  // Si el globo se saldría de la pantalla (teléfonos), se desplaza lo justo para que quede visible.
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!open || !el) return;
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    const w = document.documentElement.clientWidth;
    let dx = 0;
    if (r.right > w - 8) dx = w - 8 - r.right;
    if (r.left + dx < 8) dx = 8 - r.left;
    if (dx) el.style.transform = `translateX(${dx}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPinned(false); setHover(false); } };
    const onDown = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setPinned(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); };
  }, [open]);

  return (
    <span className={`help${dark ? ' help-dark' : ''}`} ref={ref} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        className="help-btn"
        aria-label={`Ayuda: ${entry.title}`}
        aria-expanded={open}
        aria-controls={tipId}
        onClick={() => setPinned((p) => !p)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
      >?</button>
      <span id={tipId} ref={popRef} role="tooltip" hidden={!open} className={`help-pop help-${align}`}>
        <strong>{entry.title}</strong>
        <span className="help-what">{entry.what}</span>
        {entry.how ? <span className="help-how"><b>Cómo funciona:</b> {entry.how}</span> : null}
      </span>
    </span>
  );
}

/** Encabezado de tarjeta: titulo a la izquierda e icono de ayuda arriba a la derecha. */
export function CardHead({ title, help, children }: { title: React.ReactNode; help: HelpId; children?: React.ReactNode }) {
  return (
    <div className="card-head">
      <h2>{title}{children}</h2>
      <HelpTip id={help} />
    </div>
  );
}
