import Alert from "@mui/material/Alert";
import { ApiError } from "../api/ApiClient";

type ValidationError = { instancePath?: string; message?: string };

/** Explains a failed request in reviewer terms. */
const ApiErrorAlert = ({ error }: { error: unknown }) => {
  if (!(error instanceof ApiError)) {
    return (
      <Alert severity="error">
        Something went wrong. Check your connection and try again.
      </Alert>
    );
  }
  if (error.status === 403) {
    return (
      <Alert severity="error">
        Your account isn't on this service's list of reviewers.
      </Alert>
    );
  }
  const errors = (error.body.errors ?? []) as ValidationError[];
  return (
    <Alert severity="error">
      {error.message}
      {errors.length > 0 && (
        <ul>
          {errors.map((e) => (
            <li key={`${e.instancePath}:${e.message}`}>
              {e.instancePath ? `${e.instancePath}: ` : ""}
              {e.message}
            </li>
          ))}
        </ul>
      )}
      {error.body.errorId && <div>Error ID: {error.body.errorId}</div>}
    </Alert>
  );
};

export default ApiErrorAlert;
