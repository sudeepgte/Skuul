import type { ReactNode } from 'react';
import type { Pagination } from '../types';

export function StatusBadge({ status }: { status: string }) {
  const upper = status.toUpperCase();
  let tone = 'info';
  if (
    ['APPROVED', 'ACTIVE', 'PUBLISHED', 'VERIFIED', 'GRANTED', 'COMPLETED', 'ACCEPTED', 'PRESENT', 'CONFIRMED', 'IMPORTED', 'VALID', 'GRADED', 'SUBMITTED'].includes(upper)
  ) {
    tone = 'ok';
  } else if (
    ['PENDING', 'PENDING_APPROVAL', 'DRAFT', 'SCHEDULED', 'PREVIEW', 'INTERESTED', 'INFO_REQUESTED', 'UNMATCHED', 'EXCUSED'].includes(upper)
  ) {
    tone = 'warn';
  } else if (
    ['REJECTED', 'SUSPENDED', 'DISABLED', 'CANCELLED', 'CLOSED', 'WITHDRAWN', 'DENIED', 'INVALID', 'FAILED', 'DECLINED', 'REMOVED', 'ABSENT', 'REVOKED'].includes(upper)
  ) {
    tone = 'err';
  }
  return <span className={`sa-pill ${tone}`}>{upper.replace(/_/g, ' ')}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="sa-empty">
      <h4>{title}</h4>
      <p style={{ margin: '0 0 12px', fontSize: '0.86rem' }}>{description}</p>
      {action}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="sa-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="sa-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sa-modal-head">
          <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{title}</h3>
          <button type="button" className="btn btn-secondary sa-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PaginationBar({
  pagination,
  onPage,
}: {
  pagination: Pagination;
  onPage: (page: number) => void;
}) {
  if (pagination.total <= pagination.limit) return null;
  return (
    <div className="sa-pagination">
      <span>
        Page {pagination.page} of {pagination.totalPages} · {pagination.total} records
      </span>
      <div className="sa-actions">
        <button
          type="button"
          className="btn btn-secondary sa-btn-sm"
          disabled={pagination.page <= 1}
          onClick={() => onPage(pagination.page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-secondary sa-btn-sm"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => onPage(pagination.page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString();
}
