import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { ApiError } from "../src/api/ApiClient";
import {
  fakeApiClient,
  pendingReview,
  REVIEWER,
  renderReviewPage,
} from "./helpers";

const NOW = new Date().toISOString();

describe("a pending review", () => {
  test("shows the request and its payload", async () => {
    renderReviewPage(fakeApiClient());

    expect(
      await screen.findByRole("heading", {
        name: "Confirm the storybook text",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Confirm or edit the following poem"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Dragon Season" }),
    ).toBeInTheDocument();
  });

  test("approves with the form's response, defaults included", async () => {
    const client = fakeApiClient({
      confirmReview: async () =>
        pendingReview({
          status: "COMPLETED",
          decision: "APPROVE",
          response: { title: "Dragon Season" },
          confirmation_email: REVIEWER,
          confirmation_timestamp: NOW,
        }),
    });
    const confirm = client.confirmReview;
    renderReviewPage(client);

    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" }),
    );

    await waitFor(() =>
      expect(confirm).toHaveBeenCalledWith("r1", {
        api_version: "1",
        decision: "APPROVE",
        response: { title: "Dragon Season" },
      }),
    );
    expect(
      await screen.findByText(new RegExp(`Approved by ${REVIEWER}`)),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  test("won't approve a response that fails the schema", async () => {
    const client = fakeApiClient();
    renderReviewPage(client);

    const title = await screen.findByLabelText(/Title/);
    await userEvent.clear(title);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(client.confirmReview).not.toHaveBeenCalled();
  });

  test("deny needs a reason, then sends it", async () => {
    const client = fakeApiClient({
      confirmReview: async () =>
        pendingReview({
          status: "COMPLETED",
          decision: "DENY",
          reason: "Wrong poem",
          confirmation_email: REVIEWER,
          confirmation_timestamp: NOW,
        }),
    });
    const confirm = client.confirmReview;
    renderReviewPage(client);

    const deny = await screen.findByRole("button", { name: "Deny" });
    expect(deny).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/Reason/), "  Wrong poem ");
    await userEvent.click(deny);

    expect(confirm).toHaveBeenCalledWith("r1", {
      api_version: "1",
      decision: "DENY",
      reason: "Wrong poem",
    });
    expect(
      await screen.findByText(new RegExp(`Denied by ${REVIEWER}`)),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reason: Wrong poem/)).toBeInTheDocument();
  });

  test("if someone else decided first, says who and shows the result", async () => {
    const decided = pendingReview({
      status: "COMPLETED",
      decision: "DENY",
      reason: "Nope",
      confirmation_email: "second@example.com",
      confirmation_timestamp: NOW,
    });
    const client = fakeApiClient({
      confirmReview: async () => {
        throw new ApiError(409, {
          message: "Already decided by second@example.com",
        });
      },
    });
    client.getReview
      .mockResolvedValueOnce(pendingReview())
      .mockResolvedValueOnce(decided);
    renderReviewPage(client);

    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" }),
    );

    expect(
      await screen.findByText("Already decided by second@example.com"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Denied by second@example.com/),
    ).toBeInTheDocument();
  });

  test("shows validation errors from the API and keeps the form", async () => {
    const client = fakeApiClient({
      confirmReview: async () => {
        throw new ApiError(400, {
          message: "Response does not match response_schema",
          errors: [{ instancePath: "/title", message: "must be string" }],
        });
      },
    });
    renderReviewPage(client);

    await userEvent.click(
      await screen.findByRole("button", { name: "Approve" }),
    );

    expect(
      await screen.findByText(/Response does not match response_schema/),
    ).toBeInTheDocument();
    expect(screen.getByText(/\/title: must be string/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeEnabled();
  });

  test("renders markdown without raw HTML", async () => {
    const client = fakeApiClient({
      getReview: async () =>
        pendingReview({
          payload: {
            content_type: "text/markdown",
            content:
              '<img src=x onerror="alert(1)"><script>alert(2)</script>\n\n[link](javascript:alert(3))',
          },
        }),
    });
    renderReviewPage(client);

    const payload = await screen.findByTestId("payload");
    expect(payload.querySelector("img, script")).toBeNull();
    expect(payload.querySelector("a")?.getAttribute("href") ?? "").not.toMatch(
      /^javascript:/i,
    );
  });
});

describe("a review that can't be decided", () => {
  test("past expires_at, even before the expiry runs", async () => {
    const client = fakeApiClient({
      getReview: async () =>
        pendingReview({
          expires_at: new Date(Date.now() - 1000).toISOString(),
        }),
    });
    renderReviewPage(client);

    expect(
      await screen.findByText(/This review expired on/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  test("decided, but the workflow couldn't be notified", async () => {
    const client = fakeApiClient({
      getReview: async () =>
        pendingReview({
          status: "ERROR",
          decision: "APPROVE",
          response: { title: "Dragon Season" },
          confirmation_email: REVIEWER,
          confirmation_timestamp: NOW,
          error_detail: "TaskTimedOut",
        }),
    });
    renderReviewPage(client);

    expect(await screen.findByText(/couldn't be notified/)).toBeInTheDocument();
    expect(screen.getByText("TaskTimedOut")).toBeInTheDocument();
  });

  test("cancelled", async () => {
    const client = fakeApiClient({
      getReview: async () =>
        pendingReview({ status: "CANCELLED", reason: "Execution aborted" }),
    });
    renderReviewPage(client);

    expect(await screen.findByText(/was cancelled/)).toBeInTheDocument();
    expect(screen.getByText(/Execution aborted/)).toBeInTheDocument();
  });
});

describe("loading failures", () => {
  test("not found", async () => {
    const client = fakeApiClient({
      getReview: async () => {
        throw new ApiError(404, { message: "Review not found" });
      },
    });
    renderReviewPage(client);

    expect(await screen.findByText(/Review not found/)).toBeInTheDocument();
  });

  test("not on the reviewer allowlist", async () => {
    const client = fakeApiClient({
      getReview: async () => {
        throw new ApiError(403, { message: "Forbidden" });
      },
    });
    renderReviewPage(client);

    expect(
      await screen.findByText(/isn't on this service's list of reviewers/),
    ).toBeInTheDocument();
  });
});
