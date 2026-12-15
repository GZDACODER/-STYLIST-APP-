"use server";

// The support helper (Settings → Help): a pro asks a how-to question and
// Claude answers from lib/helpKnowledge.js. It's free for every pro, can't
// see or change their account, and hands anything it isn't sure of to a
// real person by email. Nothing is stored: the browser keeps the chat.
// Needs ANTHROPIC_API_KEY in Vercel (the same key as the Assistant).
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { reportError } from "@/lib/errorAlerts";
import { HELP_SYSTEM_PROMPT } from "@/lib/helpKnowledge";
import { CONTACT_EMAIL } from "@/lib/legal";

const MODEL = "claude-opus-5-5";
// Longest question, and longest chat before "start a new one".
const MAX_QUESTION = 1000;
const MAX_TURNS = 20;
// Each pro: this many questions an hour (per server; a brake on cost, not a
// security boundary).
const PER_HOUR = 30;

const EMAIL_US = `Please email ${CONTACT_EMAIL} and a real person will help.`;

let anthropic;
const client = () => (anthropic ??= new Anthropic());

const asked = new Map();
function underLimit(userId) {
  const now = Date.now();
  const recent = (asked.get(userId) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= PER_HOUR) return false;
  recent.push(now);
  asked.set(userId, recent);
  // Don't let the list of pros grow for ever.
  if (asked.size > 5000) asked.clear();
  return true;
}

export async function helperReady() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

// history: [{ who: "me" | "helper", text }] from the browser. question: the
// new message. Returns { answer } or { error }.
export async function askHelper(history, question) {
  if (!process.env.ANTHROPIC_API_KEY) return { error: `The helper isn't switched on yet. ${EMAIL_US}` };
  const text = String(question || "").trim().slice(0, MAX_QUESTION);
  if (!text) return { error: "Type your question first." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };

  const turns = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.who === "me" || m.who === "helper") && typeof m.text === "string" && m.text.trim())
    .map((m) => ({ role: m.who === "me" ? "user" : "assistant", content: m.text.slice(0, 4000) }));
  if (turns.length >= MAX_TURNS * 2) return { error: "This chat is long. Start a new one to keep going." };
  // The first message has to be the pro's.
  while (turns.length && turns[0].role !== "user") turns.shift();
  if (!underLimit(user.id)) return { error: `That's a lot of questions in an hour. ${EMAIL_US}` };

  let response;
  try {
    response = await client().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      // Short how-to answers: quick and inexpensive.
      output_config: { effort: "low" },
      // If the model declines for safety reasons, the API retries on a
      // fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // The same text every time, so it's cached and costs a tenth to re-read.
      system: [{ type: "text", text: HELP_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [...turns, { role: "user", content: text }],
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return { error: `The helper is busy right now. Try again in a minute, or ${EMAIL_US.toLowerCase()}` };
    }
    if (error instanceof Anthropic.AuthenticationError) {
      await reportError("Support helper", new Error("The Anthropic API key was refused (check ANTHROPIC_API_KEY in Vercel)"));
      return { error: `The helper isn't working right now. ${EMAIL_US}` };
    }
    if (error instanceof Anthropic.APIError) {
      await reportError("Support helper", error, { extra: `Anthropic API status ${error.status || "?"}` });
      return { error: `The helper couldn't answer just now. ${EMAIL_US}` };
    }
    await reportError("Support helper", error);
    return { error: `The helper couldn't answer just now. ${EMAIL_US}` };
  }

  if (response.stop_reason === "refusal") return { error: `The helper can't help with that one. ${EMAIL_US}` };
  const answer = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
  if (!answer) return { error: `The helper couldn't answer just now. ${EMAIL_US}` };
  return { answer };
}
