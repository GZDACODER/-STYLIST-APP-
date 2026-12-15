// Settings → Messages. Each section is its own page, so it loads only its
// own code (see components/dash/SettingsShell).
import { BRAND_NAME } from "@/lib/brand";
import SettingsShell from "@/components/dash/SettingsShell";
import { MessagesSection } from "../parts/messages";

export const metadata = { title: `Messages · ${BRAND_NAME}` };

export default function Page() {
  return (
    <SettingsShell active="messages" subtitle="Ready-made messages to clients, review requests and your Monday client list.">
      <MessagesSection />
    </SettingsShell>
  );
}
