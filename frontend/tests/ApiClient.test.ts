import { describe, expect, test, vi } from "vitest";
import { ApiError, createApiClient } from "../src/api/ApiClient";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("createApiClient", () => {
  test("sends the ID token from refresh as a bearer token", async () => {
    const fetch = vi.fn(
      async (url: string | URL | Request, _init?: RequestInit) =>
        String(url).endsWith("/refresh")
          ? new Response("token-1")
          : json(200, { review_id: "r1" }),
    );
    const client = createApiClient({ fetch, onUnauthenticated: vi.fn() });

    expect(await client.refreshAuthToken()).toBe("token-1");
    await client.getReview("r 1");

    const [url, init] = fetch.mock.calls[1];
    expect(url).toBe("/api/review/r%201");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer token-1" });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      credentials: "include",
    });
  });

  test("on a 401, refreshes once and retries", async () => {
    const responses = [
      json(401, { message: "Unauthorized" }),
      new Response("token-2"),
      json(200, { review_id: "r1" }),
    ];
    const fetch = vi.fn(async () => responses.shift() as Response);
    const onUnauthenticated = vi.fn();
    const client = createApiClient({ fetch, onUnauthenticated });

    expect(await client.getReview("r1")).toEqual({ review_id: "r1" });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  test("sends the user to log in if refresh can't help", async () => {
    const responses = [
      json(401, { message: "Unauthorized" }),
      new Response("", { status: 401 }),
    ];
    const fetch = vi.fn(async () => responses.shift() as Response);
    const onUnauthenticated = vi.fn();
    const client = createApiClient({ fetch, onUnauthenticated });

    await expect(client.getReview("r1")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthenticated).toHaveBeenCalledOnce();
  });

  test("surfaces the API's error body", async () => {
    const fetch = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        json(409, {
          message: "Already decided by a@example.com",
          confirmation_email: "a@example.com",
        }),
    );
    const client = createApiClient({ fetch, onUnauthenticated: vi.fn() });

    const error = await client
      .confirmReview("r1", { api_version: "1", decision: "DENY", reason: "x" })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      message: "Already decided by a@example.com",
      body: { confirmation_email: "a@example.com" },
    });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ api_version: "1", decision: "DENY", reason: "x" }),
    });
  });
});
