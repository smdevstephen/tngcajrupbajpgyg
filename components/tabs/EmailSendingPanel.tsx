import { PanelShell } from "./PanelShell";
import { SendSections } from "./sending/SendSections";

export function EmailSendingPanel() {
  return (
    <PanelShell
      emoji=""
      title="Email Sending"
      accent="violet"
      subtitle="Step 1 recruiting. Step 2 application link, only if they replied. Step 3 technical call, only if they replied again. Step 4 project manager call, only if they were hired."
    >
      <SendSections />
    </PanelShell>
  );
}