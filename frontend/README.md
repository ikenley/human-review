# HumanReview frontend

React SPA where reviewers approve or deny a review. Served by CloudFront from S3 at the site root; the API is at `/api` on the same domain. Login goes through the shared auth-service (its refresh cookie is set on the parent domain).

## Pages

- `/review/:reviewId`, the link in each review email:
  - **Pending:** the title, description and payload, an **Approve** form generated from `response_schema` / `ui_schema` (react-jsonschema-form, validated with Ajv, the same engine the API uses), and **Deny** with a required reason.
  - **Read-only:** approved or denied (by whom, when, and the response or reason), expired, cancelled, or "decided, but the workflow couldn't be notified" (`ERROR`).
  - If someone else decided first, the page says who and switches to the read-only view.
- `/`: open a review by ID. There's no inbox in v1.

The payload renders as plain text, Markdown or formatted JSON. Markdown is rendered without raw HTML, and title and description are plain text.

## Development

```bash
cp .env.example .env
npm ci
npm start        # http://localhost:5173, proxies /api -> :8090 and /auth/api -> :8088
npm test
npm run typecheck
npx biome ci .
npm run build    # -> dist/, which buildspec.yml syncs to the site bucket
```

The wire types are imported from `../client/src/types.ts`, which the API's contract test keeps in sync with the server. The API client lives in `src/api/ApiClient.ts`. Tests swap it for a fake through `ApiClientProvider`.
