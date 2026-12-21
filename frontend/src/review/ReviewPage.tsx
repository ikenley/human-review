import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ApiError } from "../api/ApiClient";
import { useApiClient } from "../api/ApiClientContext";
import { formatTime } from "../shared/formatTime";
import Loadmask from "../shared/Loadmask";
import type { ConfirmRequest, Review } from "../types";
import ApiErrorAlert from "./ApiErrorAlert";
import DecisionForm from "./DecisionForm";
import PayloadView from "./PayloadView";
import ResolvedView from "./ResolvedView";

type LoadState =
  | { kind: "loading" }
  | { kind: "failed"; error: unknown }
  | { kind: "loaded"; review: Review };

/** Decidable only while PENDING and before expires_at (the API's rule). */
const isDecidable = (review: Review, now = Date.now()) =>
  review.status === "PENDING" && Date.parse(review.expires_at) > now;

const ReviewPage = () => {
  const { reviewId = "" } = useParams();
  const apiClient = useApiClient();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  /** Set when someone else decided first (409 on confirm). */
  const [conflict, setConflict] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const review = await apiClient.getReview(reviewId);
      setState({ kind: "loaded", review });
    } catch (error) {
      setState({ kind: "failed", error });
    }
  }, [apiClient, reviewId]);

  useEffect(() => {
    setState({ kind: "loading" });
    setConflict(null);
    load();
  }, [load]);

  const confirm = async (body: ConfirmRequest) => {
    try {
      const review = await apiClient.confirmReview(reviewId, body);
      setState({ kind: "loaded", review });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setConflict(error.message);
        await load();
        return;
      }
      throw error;
    }
  };

  if (state.kind === "loading") {
    return <Loadmask />;
  }
  if (state.kind === "failed") {
    return state.error instanceof ApiError && state.error.status === 404 ? (
      <Alert severity="warning">
        Review not found. Check the link, or it may have been deleted after
        expiring.
      </Alert>
    ) : (
      <ApiErrorAlert error={state.error} />
    );
  }

  const { review } = state;
  return (
    <Box component="article" sx={{ display: "grid", gap: 3 }}>
      <Box>
        <Typography variant="h4" component="h1" gutterBottom>
          {review.title}
        </Typography>
        {review.description && (
          <Typography sx={{ whiteSpace: "pre-wrap" }}>
            {review.description}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {review.task_type} · requested {formatTime(review.created_on)} ·{" "}
          {review.status === "PENDING" ? "expires" : "expiry"}{" "}
          {formatTime(review.expires_at)}
        </Typography>
      </Box>

      <PayloadView payload={review.payload} />

      <Divider />

      {conflict && <Alert severity="info">{conflict}</Alert>}
      {isDecidable(review) ? (
        <DecisionForm review={review} onConfirm={confirm} />
      ) : (
        <ResolvedView review={review} />
      )}
    </Box>
  );
};

export default ReviewPage;
