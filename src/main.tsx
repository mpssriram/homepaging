import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { reportFailure } from "./lib/diagnostics";
import "./globals.css";
import "./legacy.css";
import "./styles/cinematic-background.css";

window.addEventListener("error", () => reportFailure("script"));
window.addEventListener("unhandledrejection", () => reportFailure("unhandled"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
