import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

/** No inbox in v1: reviews are opened from the link in their email. */
const HomePage = () => {
  const navigate = useNavigate();
  const [reviewId, setReviewId] = useState("");

  return (
    <Box sx={{ display: "grid", gap: 2, maxWidth: 560 }}>
      <Typography variant="h4" component="h1">
        Human Review
      </Typography>
      <Typography>
        Open a review from the link in its email, or paste its ID.
      </Typography>
      <Box
        component="form"
        sx={{ display: "flex", gap: 1 }}
        onSubmit={(e) => {
          e.preventDefault();
          navigate(`/review/${encodeURIComponent(reviewId.trim())}`);
        }}
      >
        <TextField
          label="Review ID"
          value={reviewId}
          onChange={(e) => setReviewId(e.target.value)}
          size="small"
          fullWidth
        />
        <Button type="submit" variant="contained" disabled={!reviewId.trim()}>
          Open
        </Button>
      </Box>
    </Box>
  );
};

export default HomePage;
