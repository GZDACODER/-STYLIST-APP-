// Settings section: Messages (server component, 0088 SQL). The Monday
// client list, review requests and the message templates.
import { MondayListForm, ReviewAskForm, TemplateList } from "../MessageSettings";
import { mergeTemplates } from "@/lib/messageTemplates";
import { swapWords } from "@/lib/templates";
import { getMyTemplate } from "@/lib/templates/server";
import { me } from "./common";

export async function MessagesSection() {
  const { supabase, user } = await me("id");
  if (!user) return null;
  const [switches, saved, asked, tpl] = await Promise.all([
    supabase.from("stylists").select("retention_weekly_on, review_ask_on, review_ask_after").eq("id", user.id).maybeSingle(),
    supabase.from("message_templates").select("template_key, subject, body"),
    supabase.from("review_requests").select("client_id", { count: "exact", head: true }).not("sent_at", "is", null),
    getMyTemplate(),
  ]);
  const ready = !switches.error && !saved.error;
  const templates = mergeTemplates(saved.error ? [] : saved.data || [], (text) => swapWords(text, tpl.words));
  return (
    <>
      {!ready && (
        <p className="message error">
          Messages need one more step: run supabase/migrations/0088_retention.sql in Supabase. Until then, nothing here can
          be saved.
        </p>
      )}
      <section className="card" id="monday">
        <h2>Monday client list</h2>
        <MondayListForm on={Boolean(switches.data?.retention_weekly_on)} />
      </section>
      <section className="card" id="reviews">
        <h2>Review requests</h2>
        <ReviewAskForm
          on={Boolean(switches.data?.review_ask_on)}
          after={switches.data?.review_ask_after || 3}
          sent={asked.error ? 0 : asked.count || 0}
        />
      </section>
      <section className="card" id="templates">
        <h2>Message templates</h2>
        <TemplateList templates={templates} ready={ready} />
      </section>
    </>
  );
}
