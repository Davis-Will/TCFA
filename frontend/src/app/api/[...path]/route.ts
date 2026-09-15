import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';

const API_URL = process.env.API_URL ?? 'http://127.0.0.1:5000/api/v1';

async function forward(
  request: NextRequest,
  params: { path: string[] },
  method: string,
) {
  const session = await getSession();

  const path = params.path.join('/');
  const url = new URL(`${API_URL}/${path}`);
  url.search = request.nextUrl.search;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!['host', 'connection', 'content-length', 'cookie'].includes(lower)) {
      headers.set(key, value);
    }
  });

  if (session) {
    headers.set('Authorization', `Bearer ${session.token}`);
  }
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let body: BodyInit | undefined = undefined;
  if (!['GET', 'HEAD'].includes(method)) {
    try {
      const buffer = await request.arrayBuffer();
      if (buffer.byteLength > 0) {
        body = buffer;
      }
    } catch {
      body = undefined;
    }
  }

  let status = 502;
  let responseData: unknown = null;
  try {
    const res = await fetch(url.toString(), {
      method,
      headers,
      body,
      cache: 'no-store',
    });
    status = res.status;
    const text = await res.text();
    try {
      responseData = JSON.parse(text);
    } catch {
      responseData = text;
    }
  } catch (err) {
    status = 502;
    responseData = {
      success: false,
      error: err instanceof Error ? err.message : 'Backend unreachable',
      timestamp: new Date().toISOString(),
    };
  }

  const response = NextResponse.json(responseData, { status });
  if (status === 401) {
    response.cookies.delete('spip_session');
  }
  return response;
}

export async function GET(
  request: NextRequest,
  ctx: RouteContext<'/api/[...path]'>,
) {
  return forward(request, await ctx.params, 'GET');
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<'/api/[...path]'>,
) {
  return forward(request, await ctx.params, 'POST');
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<'/api/[...path]'>,
) {
  return forward(request, await ctx.params, 'PATCH');
}

export async function PUT(
  request: NextRequest,
  ctx: RouteContext<'/api/[...path]'>,
) {
  return forward(request, await ctx.params, 'PUT');
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<'/api/[...path]'>,
) {
  return forward(request, await ctx.params, 'DELETE');
}
