import { v4 as uuidv4, v5 as uuidv5 } from "uuid";

/** Fixed namespace for idempotent review ids. Never change it: doing so would
 *  make retried requests create new reviews. */
export const REVIEW_ID_NAMESPACE = "2555ff1f-bcc6-47c2-8f74-f28741f5837a";

/**
 * Review id for a create request.
 *
 * With an idempotency key, the id is a deterministic uuidv5 of the principal
 * and key, so a retried create maps to the same item and a conditional put
 * deduplicates it. The principal is part of the name, so two sources can't
 * collide on (or claim) each other's keys. The id is predictable to anyone who
 * knows both values; that is fine because no endpoint relies on id secrecy.
 */
export const buildReviewId = (
  sourcePrincipalId: string,
  idempotencyKey?: string,
): string =>
  idempotencyKey === undefined
    ? uuidv4()
    : // JSON-encode the pair: ARNs contain ":", so a plain join is ambiguous.
      uuidv5(
        JSON.stringify([sourcePrincipalId, idempotencyKey]),
        REVIEW_ID_NAMESPACE,
      );
