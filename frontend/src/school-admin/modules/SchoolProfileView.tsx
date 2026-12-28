import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiDownload, apiRequest } from '../api';
import { EmptyState, StatusBadge, formatDate } from '../components/ui';

interface ProfileResponse {
  school: {
    id: string;
    name: string;
    code: string;
    registrationNumber: string | null;
    schoolType: string | null;
    board: string | null;
    establishedYear: number | null;
    website: string | null;
    description: string | null;
    contactEmail: string | null;
    contactNumber: string | null;
    alternatePhone: string | null;
    contactPerson: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    pinCode: string | null;
    country: string | null;
    principalName: string | null;
    principalEmail: string | null;
    principalPhone: string | null;
    status: string;
    approvedAt: string | null;
    platformRemarks: string | null;
  };
  files: { id: string; category: string; originalName: string; sizeBytes: number; createdAt: string }[];
  changeRequests: {
    id: string;
    requestedChanges: Record<string, string>;
    reason: string | null;
    status: string;
    reviewerRemarks: string | null;
    createdAt: string;
  }[];
}

export function SchoolProfileView({
  accessToken,
  onNotify,
}: {
  accessToken: string;
  onNotify: (msg: string, tone: 'success' | 'error') => void;
}) {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [reqName, setReqName] = useState('');
  const [reqBoard, setReqBoard] = useState('');
  const [reqRegNo, setReqRegNo] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<ProfileResponse>('/school-admin/profile', accessToken);
      setData(res);
      setForm({
        establishedYear: res.school.establishedYear?.toString() ?? '',
        website: res.school.website ?? '',
        description: res.school.description ?? '',
        contactEmail: res.school.contactEmail ?? '',
        contactNumber: res.school.contactNumber ?? '',
        alternatePhone: res.school.alternatePhone ?? '',
        contactPerson: res.school.contactPerson ?? '',
        addressLine1: res.school.addressLine1 ?? '',
        addressLine2: res.school.addressLine2 ?? '',
        city: res.school.city ?? '',
        state: res.school.state ?? '',
        pinCode: res.school.pinCode ?? '',
        country: res.school.country ?? 'India',
        principalName: res.school.principalName ?? '',
        principalEmail: res.school.principalEmail ?? '',
        principalPhone: res.school.principalPhone ?? '',
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    }
  }, [accessToken, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setFormError(null);

    // Build normalized payload: trim strings, turn empty optional fields into null.
    const payload: Record<string, string | number | null> = {};
    for (const [key, raw] of Object.entries(form)) {
      const trimmed = (raw ?? '').trim();
      if (key === 'establishedYear') {
        payload[key] = trimmed === '' ? null : Number(trimmed);
      } else if (key === 'website' && trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
        payload[key] = `https://${trimmed}`;
      } else {
        payload[key] = trimmed === '' ? null : trimmed;
      }
    }

    // Client-side validation for all profile fields.
    const localErrors: Record<string, string> = {};
    if (payload.establishedYear !== null && typeof payload.establishedYear === 'number') {
      const maxYear = new Date().getFullYear() + 1;
      if (!Number.isInteger(payload.establishedYear) || payload.establishedYear < 1800 || payload.establishedYear > maxYear) {
        localErrors.establishedYear = `Enter a valid year between 1800 and ${maxYear}.`;
      }
    }
    if (typeof payload.website === 'string') {
      if (payload.website.length > 255) {
        localErrors.website = 'Website must be 255 characters or fewer.';
      } else {
        try {
          const url = new URL(payload.website);
          if (!url.hostname.includes('.')) {
            localErrors.website = 'Enter a valid website URL (e.g. https://school.edu).';
          }
        } catch {
          localErrors.website = 'Enter a valid website URL (e.g. https://school.edu).';
        }
      }
    }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (typeof payload.contactEmail === 'string' && !emailRe.test(payload.contactEmail)) {
      localErrors.contactEmail = 'Enter a valid official email address.';
    }
    if (typeof payload.principalEmail === 'string' && !emailRe.test(payload.principalEmail)) {
      localErrors.principalEmail = 'Enter a valid principal email address.';
    }
    const phoneRe = /^[+\d\s()-]{7,40}$/;
    const phoneFields: [string, string][] = [
      ['contactNumber', 'Official Phone'],
      ['alternatePhone', 'Alternate Phone'],
      ['principalPhone', 'Principal Phone'],
    ];
    for (const [key, label] of phoneFields) {
      const val = payload[key];
      if (typeof val === 'string') {
        const digits = val.replace(/\D/g, '');
        if (val.length > 40 || !phoneRe.test(val) || digits.length < 7 || digits.length > 12) {
          localErrors[key] = `Enter a valid ${label.toLowerCase()} (7–12 digits).`;
        }
      }
    }
    if (typeof payload.pinCode === 'string' && !/^[A-Za-z0-9\s-]{4,20}$/.test(payload.pinCode)) {
      localErrors.pinCode = 'PIN Code must be 4–20 alphanumeric characters.';
    }
    const maxLenFields: [string, string, number][] = [
      ['contactPerson', 'Contact Person', 150],
      ['principalName', 'Principal Name', 150],
      ['addressLine1', 'Address Line 1', 200],
      ['addressLine2', 'Address Line 2', 200],
      ['city', 'City', 100],
      ['state', 'State', 100],
      ['country', 'Country', 100],
      ['description', 'School Description', 2000],
    ];
    for (const [key, label, max] of maxLenFields) {
      const val = payload[key];
      if (typeof val === 'string' && val.length > max) {
        localErrors[key] = `${label} must be ${max} characters or fewer.`;
      }
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setFormError('Please correct the highlighted fields and try again.');
      setSaving(false);
      return;
    }

    try {
      await apiRequest('/school-admin/profile', accessToken, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onNotify('School profile updated successfully', 'success');
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.details && err.details.length > 0) {
        const nextFieldErrors: Record<string, string> = {};
        const knownKeys = Object.keys(form);
        for (const msg of err.details) {
          const matchedKey = knownKeys.find((k) => msg.toLowerCase().includes(k.toLowerCase()));
          if (matchedKey && !nextFieldErrors[matchedKey]) {
            nextFieldErrors[matchedKey] = msg;
          }
        }
        setFieldErrors(nextFieldErrors);
        setFormError(err.details.join(' · '));
        onNotify(err.details[0], 'error');
      } else {
        const msg = err instanceof Error ? err.message : 'Failed to update profile';
        setFormError(msg);
        onNotify(msg, 'error');
      }
    } finally {
      setSaving(false);
    }
  }

  async function uploadFile(file: File | undefined, type: 'logo' | 'document') {
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiRequest(`/school-admin/profile/documents?type=${type}`, accessToken, {
        method: 'POST',
        body: fd,
      });
      onNotify(`${type === 'logo' ? 'Logo' : 'Document'} uploaded securely`, 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  }

  async function submitChangeRequest(e: FormEvent) {
    e.preventDefault();
    const requestedChanges: Record<string, string> = {};
    if (reqName.trim()) requestedChanges.name = reqName.trim();
    if (reqBoard.trim()) requestedChanges.board = reqBoard.trim();
    if (reqRegNo.trim()) requestedChanges.registrationNumber = reqRegNo.trim();
    try {
      await apiRequest('/school-admin/profile/change-requests', accessToken, {
        method: 'POST',
        body: JSON.stringify({ requestedChanges, reason: reqReason.trim() || undefined }),
      });
      setReqName('');
      setReqBoard('');
      setReqRegNo('');
      setReqReason('');
      onNotify('Sensitive change request submitted for Super Admin review', 'success');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit change request', 'error');
    }
  }

  if (!data) return <div className="sa-panel">Loading school profile...</div>;

  return (
    <>
      <div className="sa-panel">
        <div className="sa-panel-head">
          <div>
            <h3 className="sa-panel-title">{data.school.name}</h3>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              Code: {data.school.code} · Reg: {data.school.registrationNumber ?? '-'} · Board:{' '}
              {data.school.board ?? '-'} · Approved: {formatDate(data.school.approvedAt)}
            </span>
          </div>
          <StatusBadge status={data.school.status} />
        </div>
        {data.school.platformRemarks && (
          <div className="alert alert-success">
            <strong>Platform Admin Remarks:</strong> {data.school.platformRemarks}
          </div>
        )}

        <form onSubmit={(e) => void saveProfile(e)} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>
              <strong>Could not save profile:</strong> {formError}
            </div>
          )}
          <div className="sa-form-grid">
            {[
              ['establishedYear', 'Established Year', 'number'],
              ['website', 'Website', 'text'],
              ['contactEmail', 'Official Email', 'email'],
              ['contactNumber', 'Official Phone', 'text'],
              ['alternatePhone', 'Alternate Phone', 'text'],
              ['contactPerson', 'Contact Person', 'text'],
              ['addressLine1', 'Address Line 1', 'text'],
              ['addressLine2', 'Address Line 2', 'text'],
              ['city', 'City', 'text'],
              ['state', 'State', 'text'],
              ['pinCode', 'PIN Code', 'text'],
              ['country', 'Country', 'text'],
              ['principalName', 'Principal Name', 'text'],
              ['principalEmail', 'Principal Email', 'email'],
              ['principalPhone', 'Principal Phone', 'text'],
            ].map(([key, label, type]) => (
              <div className="sa-field" key={key}>
                <label>{label}</label>
                <input
                  className="sa-input"
                  type={type}
                  value={form[key] ?? ''}
                  aria-invalid={Boolean(fieldErrors[key])}
                  style={fieldErrors[key] ? { borderColor: '#DA7B93', boxShadow: '0 0 0 2px rgba(218,123,147,0.28)' } : undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm((f) => ({ ...f, [key]: val }));
                    if (fieldErrors[key]) {
                      setFieldErrors((fe) => {
                        const copy = { ...fe };
                        delete copy[key];
                        return copy;
                      });
                    }
                  }}
                />
                {fieldErrors[key] && (
                  <span style={{ fontSize: '0.73rem', color: '#F2A3B7', marginTop: 2 }}>
                    {fieldErrors[key]}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="sa-field" style={{ marginTop: 12 }}>
            <label>School Description</label>
            <textarea
              className="sa-textarea"
              value={form.description ?? ''}
              aria-invalid={Boolean(fieldErrors.description)}
              style={fieldErrors.description ? { borderColor: '#DA7B93' } : undefined}
              onChange={(e) => {
                setForm((f) => ({ ...f, description: e.target.value }));
                if (fieldErrors.description) {
                  setFieldErrors((fe) => {
                    const copy = { ...fe };
                    delete copy.description;
                    return copy;
                  });
                }
              }}
            />
            {fieldErrors.description && (
              <span style={{ fontSize: '0.73rem', color: '#F2A3B7', marginTop: 2 }}>
                {fieldErrors.description}
              </span>
            )}
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>
      </div>

      <div className="sa-grid-2">
        <div className="sa-panel">
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Private Documents &amp; Logo</h3>
          </div>
          <div className="sa-actions" style={{ marginBottom: 14 }}>
            <label className="btn btn-secondary sa-btn-sm" style={{ cursor: 'pointer' }}>
              Upload Logo (PNG/JPG)
              <input
                type="file"
                accept=".png,.jpg,.jpeg"
                hidden
                onChange={(e) => void uploadFile(e.target.files?.[0], 'logo')}
              />
            </label>
            <label className="btn btn-secondary sa-btn-sm" style={{ cursor: 'pointer' }}>
              Upload Document (PDF/JPG/PNG)
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                hidden
                onChange={(e) => void uploadFile(e.target.files?.[0], 'document')}
              />
            </label>
          </div>
          {data.files.length === 0 ? (
            <EmptyState
              title="No documents uploaded"
              description="Uploaded logos and verification documents are stored privately and require authentication to download."
            />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Type</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.files.map((f) => (
                    <tr key={f.id}>
                      <td>
                        {f.originalName}
                        <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                          {Math.round(f.sizeBytes / 1024)} KB · {formatDate(f.createdAt)}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={f.category} />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary sa-btn-sm"
                          onClick={() =>
                            void apiDownload(`/files/${f.id}/download`, accessToken, f.originalName).catch(
                              (err: Error) => onNotify(err.message, 'error'),
                            )
                          }
                        >
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="sa-panel">
          <div className="sa-panel-head">
            <h3 className="sa-panel-title">Request Sensitive Change (Super Admin Review)</h3>
          </div>
          <form onSubmit={(e) => void submitChangeRequest(e)}>
            <div className="sa-form-grid">
              <div className="sa-field">
                <label>New School Name</label>
                <input className="sa-input" value={reqName} onChange={(e) => setReqName(e.target.value)} />
              </div>
              <div className="sa-field">
                <label>New Board</label>
                <input className="sa-input" value={reqBoard} onChange={(e) => setReqBoard(e.target.value)} />
              </div>
              <div className="sa-field">
                <label>New Reg. Number</label>
                <input className="sa-input" value={reqRegNo} onChange={(e) => setReqRegNo(e.target.value)} />
              </div>
            </div>
            <div className="sa-field" style={{ marginTop: 10 }}>
              <label>Reason</label>
              <textarea className="sa-textarea" value={reqReason} onChange={(e) => setReqReason(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-secondary sa-btn-sm" style={{ marginTop: 10 }}>
              Submit Change Request
            </button>
          </form>

          {data.changeRequests.length > 0 && (
            <div className="sa-table-wrap" style={{ marginTop: 14 }}>
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Changes</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.changeRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{JSON.stringify(r.requestedChanges)}</td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td>{formatDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
