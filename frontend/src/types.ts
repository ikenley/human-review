// Wire types for GET responses live in ../client (contract-tested against
// the API). The confirm request and error bodies are human-only, so they're
// defined here.
export type {
  JsonSchemaObject,
  Review,
  ReviewDecision,
  ReviewPayload,
  ReviewStatus,
} from "../../client/src/types.ts";
export { API_VERSION } from "../../client/src/types.ts";

/** Body of POST /api/review/{id}/confirm. */
export type ConfirmRequest =
  | { api_version: "1"; decision: "APPROVE"; response: Record<string, unknown> }
  | { api_version: "1"; decision: "DENY"; reason: string };

/** Error bodies: `{ message, ...details }`. A 409 on confirm carries who
 *  decided and when. */
export type ApiErrorBody = {
  message?: string;
  errorId?: string;
  errors?: unknown[];
  status?: string;
  decision?: string | null;
  confirmation_email?: string | null;
  confirmation_timestamp?: string | null;
};
