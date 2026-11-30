import { PanelShell } from "./PanelShell";
import { TemplateManager } from "./templates/TemplateManager";

export function TemplatesPanel() {
  return (
    <PanelShell
      emoji="📝"
      title="Managing Templates"
      accent="amber"
      bare
      subtitle="Four steps. Step 1 is the recruiting note. Later steps go only to people who replied, then to people who are hired. The bot is not trading yet."
    >
      <TemplateManager />
    </PanelShell>
  );
}