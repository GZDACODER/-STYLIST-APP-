// Rewards program (roadmap phase 1, supabase/migrations/0087_rewards.sql):
// the words and small helpers shared by Settings, the client home, the
// Clients page and the emails. No server code here, so pages can use it.

// The invite's wording when the business hasn't written its own.
export const REWARDS_INVITE_DEFAULT =
  "Thanks for coming back. Join our rewards with your name and birthday, and you'll get your own rewards ID and a treat on your birthday.";
export const REWARDS_INVITE_MAX = 400;

// The business's wording, tidied: trimmed, at most 400 characters, at most
// two line breaks in a row. Empty means "use the default".
export function cleanInviteText(text) {
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, REWARDS_INVITE_MAX)
    .trim();
}

export const inviteWords = (text) => cleanInviteText(text) || REWARDS_INVITE_DEFAULT;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// "MM-DD" from a month (1-12) and day, or null if that day doesn't exist
// (Feb 29 is allowed). Never a year.
export function monthDay(month, day) {
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(m) || !Number.isInteger(d) || m < 1 || m > 12 || d < 1 || d > DAYS_IN[m - 1]) return null;
  return `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// "03-07" -> "March 7".
export function birthdayWords(md) {
  if (!/^\d{2}-\d{2}$/.test(String(md || ""))) return "";
  return `${MONTHS[Number(md.slice(0, 2)) - 1]} ${Number(md.slice(3))}`;
}

// Members whose birthday falls in the month of `today` ("YYYY-MM-DD"),
// soonest day first. clients: [{ birthday: "MM-DD", rewards }].
export function birthdaysThisMonth(clients, today) {
  const month = String(today || "").slice(5, 7);
  return (clients || [])
    .filter((c) => c.rewards && typeof c.birthday === "string" && c.birthday.slice(0, 2) === month)
    .sort((a, b) => a.birthday.localeCompare(b.birthday) || String(a.name).localeCompare(String(b.name)));
}

// Sorting rewards IDs in order: "R-1002" after "R-1001", "R-10000" last.
export const rewardsNumber = (id) => Number(String(id || "").replace(/\D/g, "")) || 0;
