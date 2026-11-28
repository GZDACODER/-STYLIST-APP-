// A Stripe notice whose signature check failed: is it a test-mode (sandbox)
// notice sent to the live site? Unverified, so only used to decide whether
// the failure is worth an alert email, never to act on the notice.
export function isTestModeNotice(body, secretKey = process.env.STRIPE_SECRET_KEY) {
  try {
    return JSON.parse(body)?.livemode === false && !String(secretKey || "").trim().startsWith("sk_test_");
  } catch {
    return false;
  }
}
