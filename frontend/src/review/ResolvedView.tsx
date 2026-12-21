import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Form from "@rjsf/mui";
import type { UiSchema } from "@rjsf/utils";
import validator from "@rjsf/validator-ajv8";
import { formatTime } from "../shared/formatTime";
import type { Review } from "../types";
import ArrayFieldItemTemplate from "./ArrayFieldItemTemplate";

/** Overrides of @rjsf/mui's templates; stable, so defined once. */
const templates = { ArrayFieldItemTemplate };

const decidedBy = (review: Review) =>
  `${review.decision === "APPROVE" ? "Approved" : "Denied"} by ${
    review.confirmation_email ?? "another reviewer"
  } on ${formatTime(review.confirmation_timestamp)}`;

/** Read-only view for any review that can no longer be decided. */
const ResolvedView = ({ review }: { review: Review }) => (
  <Box sx={{ display: "grid", gap: 3 }}>
    <StatusAlert review={review} />
    {review.decision === "APPROVE" && review.response && (
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>
          Response
        </Typography>
        <Form
          schema={review.response_schema}
          uiSchema={{
            ...(review.ui_schema as UiSchema | undefined),
            "ui:submitButtonOptions": { norender: true },
          }}
          templates={templates}
          formData={review.response}
          validator={validator}
          readonly
        />
      </Paper>
    )}
  </Box>
);

const StatusAlert = ({ review }: { review: Review }) => {
  switch (review.status) {
    case "COMPLETED":
      return (
        <Alert severity={review.decision === "APPROVE" ? "success" : "info"}>
          <AlertTitle>{decidedBy(review)}</AlertTitle>
          {review.decision === "DENY" && review.reason && (
            <>Reason: {review.reason}</>
          )}
        </Alert>
      );
    case "ERROR":
      return review.decision ? (
        <Alert severity="warning">
          <AlertTitle>{decidedBy(review)}</AlertTitle>
          The decision was recorded, but the workflow that asked for it couldn't
          be notified. Whoever runs that workflow will need to follow up.
          {review.error_detail && <Detail text={review.error_detail} />}
        </Alert>
      ) : (
        <Alert severity="error">
          <AlertTitle>This review couldn't be processed</AlertTitle>
          {review.error_detail && <Detail text={review.error_detail} />}
        </Alert>
      );
    case "CANCELLED":
      return (
        <Alert severity="info">
          <AlertTitle>
            This review was cancelled by the workflow that requested it
          </AlertTitle>
          {review.reason && <>Reason: {review.reason}</>}
        </Alert>
      );
    // EXPIRED, or PENDING past expires_at (the expiry hasn't run yet).
    default:
      return (
        <Alert severity="info">
          <AlertTitle>
            This review expired on {formatTime(review.expires_at)} without a
            decision
          </AlertTitle>
        </Alert>
      );
  }
};

const Detail = ({ text }: { text: string }) => (
  <Typography
    variant="body2"
    component="pre"
    sx={{ mt: 1, whiteSpace: "pre-wrap", fontFamily: "monospace" }}
  >
    {text}
  </Typography>
);

export default ResolvedView;
