"use client";
import { errorCopy, retryText } from "@/copy/id";

export class ClientApiError extends Error {
  constructor(public code: string, public status: number, public data: Record<string, unknown>) {
    super(errorCopy[code] ?? errorCopy.INTERNAL);
  }
  get userMessage(): string {
    return (errorCopy[this.code] ?? errorCopy.INTERNAL) + (this.code === "RATE_LIMITED" ? retryText(this.data.retry_at as string | undefined) : "");
  }
}

export async function api<T>(url: string, init: { method?: string; body?: unknown; signal?: AbortSignal; keepalive?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal, keepalive: init.keepalive, credentials: "same-origin", cache: "no-store",
    });
  } catch {
    throw new ClientApiError("NETWORK", 0, {});
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ClientApiError(data?.error?.code ?? "INTERNAL", res.status, data?.error ?? {});
  return data as T;
}
