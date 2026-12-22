# human-review

A generalized human-in-the-loop service for reviewing automated requests.

Agents, data pipelines and workflows on AWS use it to pause for a manual approval. It aims to be the smallest service that still works across many kinds of source: the caller supplies the content to review and a JSON Schema for the answer, and HumanReview handles the form, notification, expiry and callback.

## How it works

1. **Request:** a source creates a review with the [TypeScript client](client/README.md), the [Step Functions shim](sfn-shim/README.md), or a plain `POST /api/review`.
2. **Notify:** the API stores the review in DynamoDB, schedules its expiry, and emails each reviewer a link (SES).
3. **Decide:** a reviewer logs in, reads the payload, and either approves by filling out the form generated from `response_schema`, or denies with a reason.
4. **Resume:** the source learns the outcome from a Step Functions callback, a `Review Resolved` event on EventBridge, or by polling `GET /api/review/{id}`.

## Repository layout

| Path | What it is |
|---|---|
| [`api/`](api/README.md) | Express API and the expire handler: one Docker image, two Lambdas |
| [`frontend/`](frontend/README.md) | Vite + React SPA for reviewers |
| [`client/`](client/README.md) | TypeScript client for machine callers |
| [`sfn-shim/`](sfn-shim/README.md) | Lambda that lets a Step Functions state wait on a review |
| `docker-compose.yml` | DynamoDB Local |
| `buildspec.yml` | CodeBuild: test, build and deploy everything |

Each package's README covers its setup, configuration and scripts. To run the service locally, start with [`api/`](api/README.md#local-development), then [`frontend/`](frontend/README.md#development).

## Review lifecycle

The human's `decision` (`APPROVE` or `DENY`) is kept separate from the review's `status`, so a failed callback doesn't lose what the human decided.

```
PENDING ──confirm─────────────▶ COMPLETED   (decision set)
        ──cancel──────────────▶ CANCELLED
        ──expires_at reached──▶ EXPIRED
        ──create fails partway─▶ ERROR

COMPLETED / CANCELLED / EXPIRED ──callback or event fails──▶ ERROR
                                  (error_detail set; any decision is kept)
```

Every transition is a DynamoDB conditional update on the current status, so when a confirm, cancel or expiry race, exactly one wins. A reviewer who loses the race sees who decided and when.

## API

All paths start with `/api`. Request bodies carry `api_version` (currently `"1"`), the version of this HTTP contract.

| Endpoint | Who may call it |
|---|---|
| `POST /api/review` | Allowlisted machine |
| `GET /api/review/{id}` | Any allowlisted machine or human |
| `POST /api/review/{id}/confirm` | Allowlisted human |
| `POST /api/review/{id}/cancel` | The machine principal that created the review |
| `GET /api/status`, `/api/status/info` | Anyone (health and version) |

### Create

```jsonc
// POST /api/review
{
  "api_version": "1",
  "idempotency_key": "storybook-ord-98765-text",       // optional
  "task_type": "REVIEW_STORYBOOK_TEXT",
  "schema_version": "1",                               // opaque; versioned by the caller per task_type
  "title": "Confirm the storybook text",               // plain text
  "description": "Confirm or edit the following poem", // plain text
  "notify": ["approver@example.com"],                  // 1-20; each must be in allowed_human_emails
  "expires_at": "2026-12-23T15:30:00Z",                // optional; default 7 days, max 1 year
  "payload": {
    "content_type": "text/markdown",                   // text/plain | text/markdown | application/json
    "content": "# Dragon Season\n..."
  },
  "response_schema": {                                 // JSON Schema; the root must be an object
    "type": "object",
    "properties": {
      "title": { "type": "string", "title": "Title", "default": "Dragon Season" }
    },
    "required": ["title"]
  },
  "ui_schema": {},                                     // optional RJSF uiSchema
  "context": {                                         // optional; never returned by the API
    "type": "STEP_FUNCTION",                           // STEP_FUNCTION | NONE (default)
    "task_token": "AAAA..."
  }
}
```

| Status | Meaning |
|---|---|
| `201` | Created: `{ review_id, status, url }` |
| `200` | This principal already used the `idempotency_key`; same body, for the existing review (check `status`) |
| `400` | Invalid body, `response_schema`, `notify` address or `expires_at` |
| `413` | The review is over 350 KB (DynamoDB's item limit is 400 KB) |
| `502` | Stored, but scheduling or email failed. The review is now `ERROR`, and no callback or event follows. |

After a `502`, retrying with the same `idempotency_key` returns the same `ERROR` review. Use a new key to try again.

**Idempotency:** with a key, `review_id` is a UUIDv5 of the principal and key, and the insert is conditional. Including the principal stops sources from colliding with each other's keys. The ID is predictable to anyone who knows both values, which is fine because every review endpoint requires authentication.

### Get

Returns the review without `context`. For the full set of fields, see [`Review.ts`](api/src/components/review/Review.ts).

### Confirm

```jsonc
// POST /api/review/{id}/confirm
{ "api_version": "1", "decision": "APPROVE", "response": { "title": "Dragon Season" } }
{ "api_version": "1", "decision": "DENY", "reason": "The second stanza doesn't scan" }
```

| Status | Meaning |
|---|---|
| `200` | Decision recorded. If the callback or event failed, `status` is `ERROR` and `error_detail` is set. |
| `400` | `response` doesn't match `response_schema`, or a denial has no `reason` |
| `409` | Already resolved or past `expires_at`. Includes `status`, `decision`, `confirmation_email` and `confirmation_timestamp`. |
| `413` | The response would push the review past 350 KB, or the Step Functions output past 256 KiB |

### Cancel

```jsonc
// POST /api/review/{id}/cancel
{ "api_version": "1", "reason": "Execution aborted" }
```

Returns `200`, including when the review was already cancelled, or `409` if it was resolved some other way.

## Callbacks and events

After a confirm, cancel or expiry, the handler does two things inline:

1. **Step Functions callback**, if `context.type` is `STEP_FUNCTION`:

   | Outcome | Call |
   |---|---|
   | Approved or denied | `SendTaskSuccess` with `{ review_id, schema_version, decision, response, reason }` |
   | Expired | `SendTaskFailure` with error `HumanReview.Expired` |
   | Cancelled | None: the source asked for it |

   A denial is a business outcome, not a failure, so state machines branch on `decision` with a Choice state.

2. **`Review Resolved` event** on the core EventBridge bus, with source `human-review` and detail `{ review_id, task_type, schema_version, status, decision, source_principal_id }`. It's published even if the callback failed. Subscribers filter on the detail and then `GET` the review, which keeps response data off the bus.

## Expiry and retention

- Each review gets a one-time EventBridge Scheduler schedule that invokes the expire Lambda and then deletes itself. Schedules aren't removed when a review is resolved early; the expire handler does nothing if the review is no longer `PENDING`.
- The handler trusts the schedule and doesn't re-check `expires_at`. Refusing an early firing would leave the review `PENDING` forever, because the schedule is already gone.
- Storage errors are thrown so the scheduler retries, then sends the invocation to a dead-letter queue.
- DynamoDB TTL is only for cleanup: reviews are deleted 90 days after `expires_at`.

## Authentication and authorization

The API accepts JWTs from a configured list of trusted issuers and pins each one's issuer, audience and signing algorithms.

- **Machines** use AWS STS `GetWebIdentityToken` (IAM outbound identity federation). The identity is the token's `sub`, which for a role session is the role ARN.
- **Humans** log in through the shared auth-service (Cognito). Their `email` is checked against the allowlist.

Issuers and allowlists live in one JSON document, stored in Lambda as an SSM SecureString:

```jsonc
{
  "issuers": [
    { "name": "aws-sts", "kind": "machine", "issuer": "<account issuer URL>",
      "audience": "human-review", "algorithms": ["ES384"] },
    { "name": "auth-service", "kind": "human", "issuer": "https://cognito-idp.<region>.amazonaws.com/<pool>",
      "audience": "<app client id>", "algorithms": ["RS256"], "token_use": "id" }
  ],
  "allowed_machine_principals": ["arn:aws:iam::<account>:role/<name>"],
  "allowed_human_emails": ["approver@example.com"]
}
```

Adding an issuer, including a non-AWS one, is a config change. Changes take effect on the next cold start.

Titles and descriptions are always treated as plain text, Markdown payloads render without raw HTML, and emails never include the payload.

## Infrastructure and deployment

Terraform lives in the separate `template-infrastructure` repo (`modules/human_review`, instantiated in `dev/human_review`). CloudFront serves the SPA from S3 and routes `/api/*` to the API Lambda.

Merging a PR to `main` starts CodeBuild, which tests every package, builds both images, and deploys the three Lambdas and the frontend.

One-time account setup: `aws iam enable-outbound-web-identity-federation`, which returns the issuer URL for the `aws-sts` entry above.

**Alarms** cover reviews that move to `ERROR`, Lambda errors, and messages in the expiry dead-letter queue. A dead-lettered message means a review is still `PENDING` because its expiry never ran. Logs are structured, with `review_id` and a stable `event` name to search on.

## Not in v1

- **Granular authorization:** any allowlisted human can see and decide any review.
- **List or inbox view:** the table has only a partition key; add a GSI once there's a defined access pattern.
- **Reminders and escalation**
- **Large payloads:** if they outgrow the item limit, store them in S3 and put an `s3_uri` in `payload`.
- **Push adapters beyond Step Functions:** EventBridge covers other sources for now.
- **Cross-account event subscriptions**
