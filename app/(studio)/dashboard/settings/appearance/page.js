// Settings > Appearance: the dashboard in light or dark (per device).
import { BRAND_NAME } from "@/lib/brand";
import SettingsShell from "@/components/dash/SettingsShell";
import AppearanceForm from "../AppearanceForm";

export const metadata = { title: `Appearance · ${BRAND_NAME}` };

export default function Page() {
  return (
    <SettingsShell active="appearance" subtitle="How your dashboard looks on this device.">
      <AppearanceForm />
    </SettingsShell>
  );
}
