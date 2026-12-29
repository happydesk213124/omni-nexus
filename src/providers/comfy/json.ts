import { networkFetch, type NetworkFetchOptions } from '../nai/http';

export interface JsonFetchResult<T> {
  status: number;
  data: T | null;
}

/** JSON reader that handles both `networkFetch` response shapes (`{ok,data}` and Response-like). */
export async function fetchJsonCompat<T = unknown>(
  url: string,
  options: NetworkFetchOptions = {},
): Promise<JsonFetchResult<T>> {
  const resp = await networkFetch(url, options);
  if (resp && typeof resp === 'object' && 'ok' in resp && 'data' in resp && typeof resp.arrayBuffer !== 'function') {
    const status = Number(resp.status || (resp.ok ? 200 : 0));
    let data: unknown = resp.data;
    if (data instanceof Uint8Array) data = new TextDecoder().decode(data);
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch { /* not JSON — hand the raw text back */ }
    }
    return { status, data: data as T };
  }
  const status = Number(resp?.status || 0);
  let data: unknown = null;
  try {
    data = await (resp as { json(): Promise<unknown> }).json();
  } catch {
    try {
      data = JSON.parse(await (resp as { text(): Promise<string> }).text());
    } catch { /* neither json() nor text() gave us JSON */ }
  }
  return { status, data: data as T };
}
