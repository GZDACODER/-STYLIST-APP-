// The two diagrams in docs/diagrams/ shown on Admin → Workflows. They
// describe internals, so they're served only to the owner through
// app/(studio)/dashboard/admin/workflows/diagram/[name]/route.js (never from
// public/). next.config.mjs makes sure the files ship with that route.
export const DIAGRAMS = {
  workflows: { file: "workflows.html", label: "Workflows", title: "Every process as a workflow" },
  "system-map": { file: "system-map.html", label: "System map", title: "The whole setup on one map" },
};

export const DIAGRAM_NAMES = Object.keys(DIAGRAMS);

// The file for an allowed name, or null for anything else.
export function diagramFile(name) {
  const key = String(name ?? "");
  return Object.hasOwn(DIAGRAMS, key) ? DIAGRAMS[key].file : null;
}

export const diagramHref = (name) => `/dashboard/admin/workflows/diagram/${name}`;
