// A stand-in for every Supabase client the app makes (admin, server,
// booking), for the email tests. Nothing leaves the process: each query is
// answered from globalThis.__emailDb, which a sample sets up first:
//   { tables: { stylists: [rows] }, rpc: { name: data | (args) => data },
//     user: { id, email }, storage: true }
// Filters (.eq, .in) narrow rows only on columns the rows have, so one
// table can serve several lookups. Writes succeed and change nothing.

const db = () => globalThis.__emailDb || {};

function query(table) {
  const filters = [];
  let mode = "many";
  let writing = false;
  const builder = {
    then(resolve, reject) {
      return Promise.resolve(answer()).then(resolve, reject);
    },
  };
  const chain = (fn) =>
    function (...args) {
      fn?.(...args);
      return builder;
    };
  for (const name of ["select", "order", "limit", "range", "gte", "lte", "gt", "lt", "neq", "not", "is", "ilike", "like", "match", "or", "filter", "contains", "upsert"]) {
    builder[name] = chain();
  }
  builder.eq = chain((col, val) => filters.push((r) => !(col in r) || String(r[col]) === String(val)));
  builder.in = chain((col, vals) => filters.push((r) => !(col in r) || vals.map(String).includes(String(r[col]))));
  let inserted = null;
  for (const name of ["update", "delete"]) builder[name] = chain(() => (writing = true));
  builder.insert = chain((payload) => (inserted = [].concat(payload).map((p, i) => ({ id: `new-${i + 1}`, ...p }))));
  builder.single = chain(() => (mode = "one"));
  builder.maybeSingle = chain(() => (mode = "one"));

  function answer() {
    const source = db().tables?.[table];
    let rows = typeof source === "function" ? source() : source || [];
    if (inserted) rows = inserted;
    else rows = rows.filter((r) => filters.every((f) => f(r)));
    if (mode === "one") return { data: rows[0] ?? null, error: null, count: rows.length };
    return { data: rows, error: null, count: rows.length };
  }
  return builder;
}

function client() {
  return {
    from: (table) => query(table),
    async rpc(name, args) {
      const value = db().rpc?.[name];
      if (value === undefined) return { data: null, error: { message: `${name} is not in this sample` } };
      return { data: typeof value === "function" ? value(args) : value, error: null };
    },
    auth: {
      async getUser() {
        return { data: { user: db().user || null }, error: null };
      },
      async getSession() {
        return { data: { session: null }, error: null };
      },
      async verifyOtp() {
        return { error: null };
      },
      async signInWithOtp() {
        return { error: null };
      },
      async signOut() {
        return { error: null };
      },
      admin: {
        async listUsers() {
          return { data: { users: db().users || [] }, error: null };
        },
        async getUserById(id) {
          const user = (db().users || []).find((u) => u.id === id) || db().user || null;
          return { data: { user }, error: null };
        },
      },
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: {}, error: null }),
        createSignedUrl: async () => ({ data: { signedUrl: "https://example.invalid/file" }, error: null }),
      }),
    },
  };
}

export function createAdminClient() {
  return client();
}
export async function createClient() {
  return client();
}
export async function createBookingClient() {
  return client();
}
export const BOOKING_COOKIE_NAME = "sb-booking-auth";
export async function getUser() {
  return db().user || null;
}
