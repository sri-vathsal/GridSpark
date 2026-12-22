export interface ApiRequestResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

const DEFAULT_TIMEOUT_MS = 45000;

function friendlyStatusError(status: number, serverMessage?: string | null): string {
  const safeServerMsg =
    typeof serverMessage === "string" && serverMessage.trim().length > 0
      ? serverMessage.trim()
      : null;

  switch (status) {
    case 400:
      return safeServerMsg ?? "Please check your inputs and try again.";
    case 401:
      return safeServerMsg ?? "Your session has expired. Please log in again.";
    case 403:
      return safeServerMsg ?? "You do not have permission to perform this action.";
    case 404:
      return safeServerMsg ?? "That workspace or resource could not be found.";
    case 409:
      return safeServerMsg ?? "A conflict occurred while saving. Please refresh and try again.";
    case 429:
      return safeServerMsg ?? "Too many requests right now. Please wait a moment and try again.";
    case 500:
    case 502:
    case 503:
    case 504:
      return "The server is temporarily unavailable. Please try again in a moment.";
    default:
      return safeServerMsg ?? "Something went wrong. Please try again.";
  }
}

/**
 * Performs a JSON API request with timeout protection, network failure recovery,
 * and safe JSON parsing so client UI components never crash on non-JSON or failed responses.
 */
export async function safeApiRequest<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<ApiRequestResult<T>> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchInit } =
    options ?? {};

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: "Request was cancelled.",
      };
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...fetchInit,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: (T & { error?: string }) | null = null;
    if (rawText.trim().length > 0) {
      try {
        parsed = JSON.parse(rawText) as T & { error?: string };
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: friendlyStatusError(response.status, parsed?.error),
      };
    }

    if (rawText.trim().length > 0 && parsed === null) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: "Received an unexpected response from the server. Please refresh and try again.",
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed,
      error: null,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      const method = (fetchInit.method ?? "GET").toUpperCase();
      const isMutation =
        method === "POST" ||
        method === "PUT" ||
        method === "PATCH" ||
        method === "DELETE";
      return {
        ok: false,
        status: timedOut ? 408 : 0,
        data: null,
        error: timedOut
          ? isMutation
            ? "The request took too long to respond. Please refresh and check before retrying so nothing is duplicated."
            : "The request timed out. Please check your connection and try again."
          : "Request was cancelled.",
      };
    }

    return {
      ok: false,
      status: 0,
      data: null,
      error:
        "Unable to reach the server. Please check your connection and make sure the app is running, then try again.",
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
