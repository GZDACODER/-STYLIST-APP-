// Stand-ins for Next's request helpers (next/headers, next/cache,
// next/navigation, next/server), for the email tests.
const jar = new Map();

export async function cookies() {
  return {
    get: (name) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    getAll: () => [...jar.entries()].map(([name, value]) => ({ name, value })),
    set: (name, value) => jar.set(typeof name === "object" ? name.name : name, value),
    delete: (name) => jar.delete(typeof name === "object" ? name.name : name),
  };
}

export async function headers() {
  return new Map([
    ["host", "www.clientelesuite.com"],
    ["x-forwarded-proto", "https"],
    ["x-forwarded-for", "127.0.0.1"],
    ["user-agent", "email-test"],
  ]);
}

export function revalidatePath() {}
export function revalidateTag() {}
export function unstable_noStore() {}

export function redirect(to) {
  const error = new Error(`NEXT_REDIRECT ${to}`);
  error.digest = `NEXT_REDIRECT;${to}`;
  throw error;
}
export function notFound() {
  throw new Error("NEXT_NOT_FOUND");
}

export const NextResponse = {
  redirect: (url) => ({ redirect: String(url) }),
  json: (body, init) => ({ body, init }),
};
export function after(fn) {
  return typeof fn === "function" ? fn() : fn;
}
