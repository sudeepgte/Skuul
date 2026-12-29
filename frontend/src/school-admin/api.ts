import { refreshAccessToken } from '../auth/authClient';

const API_BASE = '/api/v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details: string[] | null;

  constructor(message: string, status: number, code = 'API_ERROR', details: string[] | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: string[] | null;
  };
}

export async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {},
): Promise<T> {
  const buildHeaders = (token: string): Record<string, string> => {
    const isFormData = options.body instanceof FormData;
    return {
      Authorization: `Bearer ${token}`,
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers as Record<string, string> | undefined),
    };
  };

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: buildHeaders(accessToken),
    credentials: 'include',
  });

  if (res.status === 401) {
    const refresh = await refreshAccessToken();
    if (refresh.ok) {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: buildHeaders(refresh.accessToken),
        credentials: 'include',
      });
    }
  }

  const payload = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !payload || !payload.success) {
    throw new ApiError(
      payload?.error?.message ?? `Request failed with HTTP ${res.status}`,
      res.status,
      payload?.error?.code ?? 'HTTP_ERROR',
      payload?.error?.details ?? null,
    );
  }
  return payload.data as T;
}

export async function apiDownload(
  path: string,
  accessToken: string,
  fallbackFilename: string,
): Promise<void> {
  let res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'include',
  });

  if (res.status === 401) {
    const refresh = await refreshAccessToken();
    if (refresh.ok) {
      res = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${refresh.accessToken}` },
        credentials: 'include',
      });
    }
  }

  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as Envelope<unknown> | null;
    throw new ApiError(
      errPayload?.error?.message ?? `Download failed with HTTP ${res.status}`,
      res.status,
    );
  }

  const blob = await res.blob();
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function apiFetchBlobUrl(path: string, accessToken: string): Promise<string> {
  let res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    credentials: 'include',
  });

  if (res.status === 401) {
    const refresh = await refreshAccessToken();
    if (refresh.ok) {
      res = await fetch(`${API_BASE}${path}`, {
        headers: { Authorization: `Bearer ${refresh.accessToken}` },
        credentials: 'include',
      });
    }
  }

  if (!res.ok) {
    throw new ApiError(`Failed to load file (HTTP ${res.status})`, res.status);
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
