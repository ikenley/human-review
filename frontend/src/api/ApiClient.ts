import config from "../config";
import type { ApiErrorBody, ConfirmRequest, Review } from "../types";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    super(body.message ?? `Request failed with status ${status}`);
    this.name = "ApiError";
  }
}

/** Every REST call the UI makes. Provided through ApiClientContext so tests
 *  can substitute a fake. */
export type ApiClient = {
  /** Exchanges auth-service's refresh cookie for an ID token; null if not
   *  logged in. */
  refreshAuthToken: () => Promise<string | null>;
  getReview: (reviewId: string) => Promise<Review>;
  confirmReview: (reviewId: string, body: ConfirmRequest) => Promise<Review>;
};

type Options = {
  fetch?: typeof fetch;
  /** Called when a request is still 401 after a token refresh. */
  onUnauthenticated: () => void;
};

export const createApiClient = ({
  fetch: fetchImpl = (...args) => globalThis.fetch(...args),
  onUnauthenticated,
}: Options): ApiClient => {
  let idToken: string | null = null;

  const refreshAuthToken = async () => {
    try {
      const response = await fetchImpl(`${config.authApiPrefix}/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        return null;
      }
      const token = (await response.text()).trim();
      idToken = token || null;
      return idToken;
    } catch {
      return null;
    }
  };

  const send = (path: string, init: RequestInit) =>
    fetchImpl(`${config.apiPrefix}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
    });

  /** JSON request. A 401 gets one token refresh and retry (the ID token
   *  expires hourly), then sends the user to log in. */
  const request = async <T>(path: string, init: RequestInit = {}) => {
    let response = await send(path, init);
    if (response.status === 401 && (await refreshAuthToken())) {
      response = await send(path, init);
    }
    if (response.status === 401) {
      onUnauthenticated();
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(response.status, body as ApiErrorBody);
    }
    return body as T;
  };

  const reviewPath = (reviewId: string) =>
    `/review/${encodeURIComponent(reviewId)}`;

  return {
    refreshAuthToken,
    getReview: (reviewId) => request<Review>(reviewPath(reviewId)),
    confirmReview: (reviewId, body) =>
      request<Review>(`${reviewPath(reviewId)}/confirm`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  };
};
