// Settings → Help: ask the AI helper, how to reach a person, show sample
// data, and see each page's tips again.
import { BRAND_NAME } from "@/lib/brand";
import SettingsShell from "@/components/dash/SettingsShell";
import { HelpSection } from "../parts/business";

export const metadata = { title: `Help · ${BRAND_NAME}` };

export default function Page() {
  return (
    <SettingsShell active="help">
      <HelpSection />
    </SettingsShell>
  );
}
