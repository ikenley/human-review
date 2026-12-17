import { validate, version } from "uuid";
import { describe, expect, test } from "vitest";
import { buildReviewId } from "./reviewId.ts";

describe("buildReviewId", () => {
  test("without a key, returns a random v4", () => {
    const a = buildReviewId("principal");
    const b = buildReviewId("principal");
    expect(validate(a) && version(a)).toBe(4);
    expect(a).not.toBe(b);
  });

  test("with a key, is a stable v5", () => {
    const a = buildReviewId("principal", "key");
    expect(validate(a) && version(a)).toBe(5);
    expect(buildReviewId("principal", "key")).toBe(a);
  });

  test("can't be collided by moving a ':' between principal and key", () => {
    expect(buildReviewId("arn:aws:iam::1", "role/x:k")).not.toBe(
      buildReviewId("arn:aws:iam::1:role/x", "k"),
    );
  });
});
