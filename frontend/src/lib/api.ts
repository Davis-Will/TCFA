export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  let res: Response;
  try {
    res = await fetch(`/api/${path.replace(/^\/+/, '')}`, {
      ...options,
      headers,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Network error. Please check your connection.');
  }

  const payload = (await res.json().catch(() => null)) as
    | ApiEnvelope<T>
    | null;

  if (!res.ok || !payload?.success) {
    const message =
      (payload as { message?: string } | null)?.message ??
      (payload as { error?: string } | null)?.error ??
      `Request failed with status ${res.status}`;
    throw new ApiError(res.status, message);
  }

  return payload.data;
}
