// The "Turn it off" link in the Monday client list email: opens a page
// that switches the email off with one tap, without logging in (emails are
// often opened on a phone that isn't logged in). Server code only.
//
// A pass names one business, can only switch this one email off, and lasts
// 60 days. It's signed with the server's secret, so it can't be made up or
// changed. Opening the link changes nothing: the page has a button, so an
// email scanner that opens links can't switch it off.
import { createHmac, timingSafeEqual } from "crypto";

const DAYS_VALID = 60;
const PURPOSE = "monday-list-off";

function secret() {
  const key = process.env.VISIT_PASS_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set in Vercel.");
  return key;
}

const sign = (body) => createHmac("sha256", secret()).update(`${PURPOSE}:${body}`).digest("base64url");

export function makeOffPass(stylistId, now = Date.now()) {
  const expires = Math.floor(now / 1000) + DAYS_VALID * 24 * 60 * 60;
  const body = Buffer.from(JSON.stringify({ s: stylistId, e: expires })).toString("base64url");
  return `${body}.${sign(body)}`;
}

// The business's id for a good pass, or null.
export function readOffPass(pass, now = Date.now()) {
  try {
    const [body, signature] = String(pass || "").split(".");
    if (!body || !signature) return null;
    const expected = Buffer.from(sign(body));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    const { s, e } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!/^[0-9a-f-]{36}$/i.test(String(s || "")) || !(e > now / 1000)) return null;
    return String(s);
  } catch {
    return null;
  }
}
