import Box from "@mui/material/Box";
import Markdown from "react-markdown";
import type { ReviewPayload } from "../types";

const preSx = {
  m: 0,
  p: 2,
  bgcolor: "grey.100",
  borderRadius: 1,
  overflowX: "auto",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  fontFamily: "monospace",
  fontSize: "0.875rem",
} as const;

/** What the reviewer is asked to look at. Markdown is rendered without raw
 *  HTML (react-markdown escapes it), so a caller can't inject markup. */
const PayloadView = ({ payload }: { payload: ReviewPayload }) => {
  switch (payload.content_type) {
    case "text/markdown":
      return (
        <Box className="markdown" data-testid="payload">
          <Markdown
            components={{
              a: ({ node: _node, ...props }) => (
                <a {...props} target="_blank" rel="noopener noreferrer" />
              ),
            }}
          >
            {payload.content}
          </Markdown>
        </Box>
      );
    case "text/plain":
      return (
        <Box component="pre" sx={preSx} data-testid="payload">
          {payload.content}
        </Box>
      );
    case "application/json":
      return (
        <Box component="pre" sx={preSx} data-testid="payload">
          {JSON.stringify(payload.content, null, 2)}
        </Box>
      );
  }
};

export default PayloadView;
