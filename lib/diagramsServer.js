// Reads one of the two allowed diagrams (lib/diagrams.js) from docs/diagrams/
// and wraps it in the response Admin → Workflows' iframe loads. Server only.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { diagramFile } from "./diagrams.js";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  // Even opened on its own ("Open full screen") the page runs sandboxed, with
  // no access to the site's cookies or storage, and only Clientele can frame it.
  "Content-Security-Policy": "sandbox allow-scripts; frame-ancestors 'self'",
};

// A Response for an allowed name, or null (the caller answers 404).
export async function diagramResponse(name, root = process.cwd()) {
  const file = diagramFile(name);
  if (!file) return null;
  const html = await readFile(path.join(root, "docs", "diagrams", file), "utf8");
  return new Response(html, { status: 200, headers: HEADERS });
}
