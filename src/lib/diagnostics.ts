type Failure = "script" | "unhandled" | "drone" | "frames" | "background";

// Send each category once per document, without cookies, URLs or error contents.
const reported = new Set<Failure>();
export function reportFailure(kind: Failure) {
  if (reported.has(kind)) return;
  reported.add(kind);
  console.warn("Dev Cell Club rendering issue", kind);
  if (document.documentElement.hasAttribute("data-report-failures")) {
    void fetch("/api/diagnostics", {
      method: "POST",
      headers: { "X-DevCell-Failure": kind },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      mode: "same-origin",
      keepalive: true,
    }).catch(() => {});
  }
}
