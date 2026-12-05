import { ApiError } from './api';
import type {
  ApiFailure, AssetEntry, CsrfToken, ProfilePatch, SettingsPatch, WebLogin, WebRegister,
  WebSession, WebSettings, WebUser,
} from './v1-types';

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  csrfToken?: string;
  ifMatch?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export async function v1Fetch<T>(path: `/${string}`, options: RequestOptions = {}) {
  const headers = new Headers();
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.csrfToken) headers.set('X-CSRF-Token', options.csrfToken);
  if (options.ifMatch) headers.set('If-Match', options.ifMatch);
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey);

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'same-origin',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_UNREACHABLE', '暂时连不上知途服务，请重试。');
  }

  const requestId = response.headers.get('X-Request-ID');
  const etag = response.headers.get('ETag');
  if (response.status === 204) return { data: undefined as T, etag, requestId };
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (json as ApiFailure | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? '请求失败，请重试。',
      error?.details,
      error?.request_id ?? requestId ?? undefined,
    );
  }
  if (json === null || typeof json !== 'object' || !Object.hasOwn(json, 'data')) {
    throw new ApiError(502, 'INVALID_API_RESPONSE', '服务返回了无法读取的数据。', undefined, requestId ?? undefined);
  }
  return { data: json.data as T, etag, requestId };
}

export async function uploadAsset(file: File, csrfToken: string): Promise<AssetEntry> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch('/api/v1/assets', {
    method: 'POST',
    body: form,
    headers: { 'X-CSRF-Token': csrfToken },
    credentials: 'same-origin',
  });
  const requestId = response.headers.get('X-Request-ID');
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (json as ApiFailure | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? '文件上传失败，请重试。',
      error?.details,
      error?.request_id ?? requestId ?? undefined,
    );
  }
  return (json as { data: AssetEntry }).data;
}

export const assetDownloadUrl = (id: string) => `/api/v1/assets/${id}/download`;

export const webAuth = {
  register: (body: WebRegister) => v1Fetch<WebSession>('/auth/register', { method: 'POST', body }),
  login: (body: WebLogin) => v1Fetch<WebSession>('/auth/login', { method: 'POST', body }),
  me: () => v1Fetch<WebUser>('/me'),
  csrf: () => v1Fetch<CsrfToken>('/auth/csrf'),
  logout: (csrfToken: string) => v1Fetch<void>('/auth/logout', { method: 'POST', csrfToken }),
  updateProfile: (body: ProfilePatch, csrfToken: string) =>
    v1Fetch<WebUser>('/me', { method: 'PATCH', body, csrfToken }),
  settings: () => v1Fetch<WebSettings>('/me/settings'),
  updateSettings: (body: SettingsPatch, csrfToken: string) =>
    v1Fetch<WebSettings>('/me/settings', { method: 'PATCH', body, csrfToken }),
};
