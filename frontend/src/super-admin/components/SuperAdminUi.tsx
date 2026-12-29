import type { ReactNode } from 'react';
import type { PaginationMeta } from '../types';

export function statusPillTone(status: string | null | undefined): string {
  const s = (status ?? '').toUpperCase();
  if (['ACTIVE', 'APPROVED', 'PUBLISHED', 'VERIFIED', 'SUCCESSFUL', 'RESOLVED', 'GRANTED', 'SENT'].includes(s)) {
    return 'sap-pill-green';
  }
  if (['PENDING', 'PENDING_APPROVAL', 'OPEN', 'UNDER_REVIEW', 'SCHEDULED', 'IN_PROGRESS', 'ASSIGNED', 'DRAFT', 'WAITING_FOR_USER'].includes(s)) {
    return 'sap-pill-pink';
  }
  if (['SUSPENDED', 'REJECTED', 'FAILED', 'REMOVED', 'CANCELLED', 'DISABLED', 'CRITICAL', 'EXPIRED', 'HIGH', 'HIDDEN', 'DENIED'].includes(s)) {
    return 'sap-pill-danger';
  }
  return 'sap-pill-blue';
}

export function Pill({ label }: { label: string | null | undefined }) {
  const text = label ?? '—';
  return <span className={`sap-pill ${statusPillTone(text)}`}>{text.replace(/_/g, ' ')}</span>;
}

export function MetricCard({
  label,
  value,
  hint,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'pink' | 'teal' | 'burgundy';
}) {
  return (
    <div className={`sap-metric-card ${tone === 'default' ? '' : tone}`}>
      <div className="sap-metric-label">{label}</div>
      <div className="sap-metric-value">{value}</div>
      {hint && <div className="sap-metric-hint">{hint}</div>}
    </div>
  );
}

export function LoadingPanel({ text = 'Loading live platform data…' }: { text?: string }) {
  return (
    <div className="sap-panel" style={{ color: 'var(--sap-muted)', fontSize: '0.88rem' }}>
      {text}
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="sap-panel">
      <div style={{ color: '#F9B8C7', fontWeight: 700, marginBottom: 8 }}>{message}</div>
      {onRetry && (
        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyPanel({ title, description }: { title: string; description: string }) {
  return (
    <div style={{ padding: '28px 18px', textAlign: 'center', color: 'var(--sap-muted)', border: '1px dashed rgba(255,255,255,0.14)', borderRadius: 14 }}>
      <div style={{ fontWeight: 700, color: '#FFFFFF', marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: '0.82rem' }}>{description}</div>
    </div>
  );
}

export function Pager({ meta, onPage }: { meta: PaginationMeta; onPage: (p: number) => void }) {
  return (
    <div className="sap-pager">
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.total.toLocaleString()} total record{meta.total === 1 ? '' : 's'}
      </span>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
          Previous
        </button>
        <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

export function SaModal({
  title,
  wide = false,
  closeOnBackdrop = true,
  onClose,
  children,
}: {
  title: string;
  wide?: boolean;
  closeOnBackdrop?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sap-modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={closeOnBackdrop ? onClose : undefined}>
      <div className={`sap-modal ${wide ? 'sap-modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="sap-modal-head">
          <h3 className="sap-modal-title">{title}</h3>
          <button type="button" className="sap-btn sap-btn-secondary sap-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return '—';
  }
}

export function SimpleBarChart({ data, color = '#DA7B93' }: { data: { label: string; value: number }[]; color?: string }) {
  if (data.length === 0) {
    return <div style={{ fontSize: '0.82rem', color: 'var(--sap-muted)', padding: '18px 0' }}>No records in this range yet.</div>;
  }
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      {data.map((item) => (
        <div key={item.label} style={{ display: 'grid', gridTemplateColumns: '76px minmax(0, 1fr) 36px', gap: 10, alignItems: 'center', fontSize: '0.78rem' }}>
          <span style={{ color: '#CFE0E3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {item.label.replace(/_/g, ' ')}
          </span>
          <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.max(4, (item.value / max) * 100)}%`, background: color, borderRadius: 999 }} />
          </div>
          <span style={{ textAlign: 'right', fontWeight: 700, color: '#FFFFFF' }}>{item.value}</span>
        </div>
      ))}
    </div>
  );
}
