// Module hooks for the email tests (tests/emails.test.mjs): lets plain Node
// load the app's server code the way Next does. "@/x" points at the repo
// root, imports without ".js" find their file, and the parts that would
// reach the outside world (Supabase, Next's request helpers) are swapped
// for the stand-ins in ./stubs. Registered by ./registerEmailLoader.mjs.
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// EMAIL_TEST_ROOT: render another copy of the app (used to compare with the
// code before a change). Defaults to this repository.
const ROOT = process.env.EMAIL_TEST_ROOT ? path.resolve(process.env.EMAIL_TEST_ROOT) : path.resolve(HERE, "../..");

const STUBS = {
  "lib/supabase/admin.js": "stubs/supabase.mjs",
  "lib/supabase/server.js": "stubs/supabase.mjs",
  "lib/supabase/booking.js": "stubs/supabase.mjs",
  "lib/supabase/user.js": "stubs/supabase.mjs",
};
const PACKAGE_STUBS = {
  "next/headers": "stubs/next.mjs",
  "next/cache": "stubs/next.mjs",
  "next/navigation": "stubs/next.mjs",
  "next/server": "stubs/next.mjs",
};

const isFile = (p) => existsSync(p) && statSync(p).isFile();

function findFile(base) {
  for (const candidate of [base, `${base}.js`, `${base}.mjs`, path.join(base, "index.js")]) {
    if (isFile(candidate)) return candidate;
  }
  return null;
}

function stubFor(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  return STUBS[rel] ? pathToFileURL(path.join(HERE, STUBS[rel])).href : null;
}

export async function resolve(specifier, context, next) {
  if (PACKAGE_STUBS[specifier]) {
    return { url: pathToFileURL(path.join(HERE, PACKAGE_STUBS[specifier])).href, shortCircuit: true };
  }
  let file = null;
  if (specifier.startsWith("@/")) {
    file = findFile(path.join(ROOT, specifier.slice(2)));
  } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    file = findFile(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
  }
  if (file) {
    return { url: stubFor(file) || pathToFileURL(file).href, shortCircuit: true, format: "module" };
  }
  return next(specifier, context);
}
