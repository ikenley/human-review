import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Form from "@rjsf/mui";
import type { UiSchema } from "@rjsf/utils";
import validator from "@rjsf/validator-ajv8";
import { useState } from "react";
import { API_VERSION, type ConfirmRequest, type Review } from "../types";
import ApiErrorAlert from "./ApiErrorAlert";
import ArrayFieldItemTemplate from "./ArrayFieldItemTemplate";

/** Overrides of @rjsf/mui's templates; stable, so defined once. */
const templates = { ArrayFieldItemTemplate };

const MAX_REASON_LENGTH = 4000;

type Props = {
  review: Review;
  /** Resolves when recorded; rejects with the API's error otherwise. */
  onConfirm: (body: ConfirmRequest) => Promise<void>;
};

/**
 * Approve (with a response generated from the review's response_schema) or
 * deny (with a reason). The API validates the response against the same
 * schema with Ajv, which is also what RJSF's validator uses.
 */
const DecisionForm = ({ review, onConfirm }: Props) => {
  const [submitting, setSubmitting] = useState<"APPROVE" | "DENY" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reason, setReason] = useState("");

  const submit = async (body: ConfirmRequest) => {
    setSubmitting(body.decision);
    setError(null);
    try {
      await onConfirm(body);
    } catch (e) {
      setError(e);
    } finally {
      setSubmitting(null);
    }
  };

  const uiSchema: UiSchema = {
    ...(review.ui_schema as UiSchema | undefined),
    "ui:submitButtonOptions": {
      submitText: submitting === "APPROVE" ? "Approving…" : "Approve",
      props: { disabled: submitting !== null, color: "success" },
    },
  };

  return (
    <Box sx={{ display: "grid", gap: 3 }}>
      {error !== null && <ApiErrorAlert error={error} />}

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>
          Approve
        </Typography>
        <Form
          schema={review.response_schema}
          uiSchema={uiSchema}
          validator={validator}
          templates={templates}
          disabled={submitting !== null}
          onSubmit={({ formData }) =>
            submit({
              api_version: API_VERSION,
              decision: "APPROVE",
              response: (formData ?? {}) as Record<string, unknown>,
            })
          }
        />
      </Paper>

      <Paper
        variant="outlined"
        component="form"
        sx={{ p: 3 }}
        onSubmit={(e) => {
          e.preventDefault();
          submit({
            api_version: API_VERSION,
            decision: "DENY",
            reason: reason.trim(),
          });
        }}
      >
        <Typography variant="h6" component="h2" gutterBottom>
          Deny
        </Typography>
        <TextField
          label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          fullWidth
          multiline
          minRows={2}
          disabled={submitting !== null}
          slotProps={{ htmlInput: { maxLength: MAX_REASON_LENGTH } }}
          helperText="Required. Sent back to the workflow that asked."
        />
        <Button
          type="submit"
          variant="contained"
          color="error"
          sx={{ mt: 2 }}
          disabled={submitting !== null || reason.trim() === ""}
        >
          {submitting === "DENY" ? "Denying…" : "Deny"}
        </Button>
      </Paper>
    </Box>
  );
};

export default DecisionForm;
