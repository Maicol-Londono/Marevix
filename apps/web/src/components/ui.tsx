import type { ReactNode } from 'react';
import { REVIEW_LABEL, CAMPAIGN_LABEL, type ReviewStatus, type CampaignStatus } from '@/demo/data';

const REVIEW_TONE: Record<ReviewStatus, string> = {
  PENDING_REVIEW: 'tone-amber', APPROVED: 'tone-green', CHANGES_REQUESTED: 'tone-red', IN_CORRECTION: 'tone-orange', POST_CORRECTION_REVIEW: 'tone-blue',
};
const CAMPAIGN_TONE: Record<CampaignStatus, string> = { DRAFT: 'tone-gray', ACTIVE: 'tone-green', CLOSED: 'tone-slate' };

export function ReviewBadge({ status }: { status: ReviewStatus }) {
  return <span className={`badge ${REVIEW_TONE[status]}`}>{REVIEW_LABEL[status]}</span>;
}
export function CampaignBadge({ status }: { status: CampaignStatus }) {
  return <span className={`badge ${CAMPAIGN_TONE[status]}`}>{CAMPAIGN_LABEL[status]}</span>;
}

/** Advertencia fija: todo lo que ve debajo son datos de ejemplo del codigo, no de PostgreSQL. */
export function DemoBanner({ what }: { what?: string }) {
  return (
    <div className="demo-banner" role="note">
      <strong>Datos de demostración.</strong>{' '}
      {what ?? 'Esta información es de ejemplo, vive en el código y no proviene de la base de datos.'} No hay generación de IA, aprobación ni publicación reales.
    </div>
  );
}

/** Boton de una funcion que todavia no existe: deshabilitado y rotulado. */
export function PendingButton({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'primary' | 'danger' }) {
  return (
    <button type="button" className={`btn btn-${tone}`} disabled aria-disabled="true" title="Funcionalidad pendiente: aún no está implementada">
      {children} <span className="pending-tag">pendiente</span>
    </button>
  );
}

export function StatCard({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: string }) {
  return (
    <div className={`card stat ${tone ?? ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
      </div>
      {children ? <div className="page-actions">{children}</div> : null}
    </header>
  );
}

export function StackedBar({ parts }: { parts: { label: string; value: number; className: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div className="stacked" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(', ')}>
        {parts.filter((p) => p.value > 0).map((p) => <span key={p.label} className={p.className} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <ul className="legend">
        {parts.map((p) => <li key={p.label}><i className={p.className} /> {p.label} <b>{p.value}</b></li>)}
      </ul>
    </div>
  );
}
