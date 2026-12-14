const categories = new Set(["script", "unhandled", "drone", "frames", "background"]);

// Log only a known category. These browser reports are untrusted signals.
export default {
  fetch(request) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (request.headers.get("origin") !== new URL(request.url).origin) {
      return new Response(null, { status: 403 });
    }
    const category = request.headers.get("x-devcell-failure");
    if (!categories.has(category)) return new Response(null, { status: 400 });
    console.warn("Dev Cell rendering failure", category);
    return new Response(null, { status: 204 });
  },
};
