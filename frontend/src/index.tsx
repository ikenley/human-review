import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import config from "./config";
import "./index.css";

console.info("human-review frontend", config.version);

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
