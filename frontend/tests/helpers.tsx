import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import type { ApiClient } from "../src/api/ApiClient";
import { ApiClientProvider } from "../src/api/ApiClientContext";
import { AuthProvider } from "../src/auth/AuthContext";
import PrivateRoute from "../src/auth/PrivateRoute";
import ReviewPage from "../src/review/ReviewPage";
import type { Review } from "../src/types";

export const REVIEWER = "approver@example.com";

/** Unsigned JWT: the UI only decodes it for display. */
export const idToken = (email = REVIEWER) => {
  const b64 = (value: object) =>
    btoa(JSON.stringify(value))
      .replace(/=+$/, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${b64({ alg: "none" })}.${b64({ sub: "user-1", email })}.sig`;
};

const HOUR_MS = 60 * 60 * 1000;

export const pendingReview = (overrides: Partial<Review> = {}): Review => ({
  review_id: "r1",
  api_version: "1",
  schema_version: "1",
  task_type: "REVIEW_STORYBOOK_TEXT",
  status: "PENDING",
  created_on: new Date(Date.now() - HOUR_MS).toISOString(),
  updated_on: new Date(Date.now() - HOUR_MS).toISOString(),
  expires_at: new Date(Date.now() + 24 * HOUR_MS).toISOString(),
  source_principal_id: "arn:aws:iam::000000000000:role/test",
  notify: [REVIEWER],
  title: "Confirm the storybook text",
  description: "Confirm or edit the following poem",
  payload: { content_type: "text/markdown", content: "# Dragon Season" },
  response_schema: {
    type: "object",
    properties: {
      title: { type: "string", title: "Title", default: "Dragon Season" },
    },
    required: ["title"],
  },
  ...overrides,
});

/** Every method is a vi.fn mock; pass implementations to override. */
export const fakeApiClient = (overrides: Partial<ApiClient> = {}) => ({
  refreshAuthToken: vi.fn<ApiClient["refreshAuthToken"]>(
    overrides.refreshAuthToken ?? (async () => idToken()),
  ),
  getReview: vi.fn<ApiClient["getReview"]>(
    overrides.getReview ?? (async () => pendingReview()),
  ),
  confirmReview: vi.fn<ApiClient["confirmReview"]>(
    overrides.confirmReview ?? (async () => pendingReview()),
  ),
});

/** Renders the review route the way App does, around a fake API client. */
export const renderReviewPage = (client: ApiClient, reviewId = "r1") =>
  render(
    <ApiClientProvider client={client}>
      <AuthProvider onUnauthenticated={vi.fn()}>
        <MemoryRouter initialEntries={[`/review/${reviewId}`]}>
          <Routes>
            <Route
              path="/review/:reviewId"
              element={
                <PrivateRoute>
                  <ReviewPage />
                </PrivateRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </ApiClientProvider>,
  );
