export type TemplateStep = 1 | 2 | 3 | 4;

export const TEMPLATE_STEPS: {
  id: TemplateStep;
  label: string;
  short: string;
  audience: string;
}[] = [
  {
    id: 1,
    label: "Recruiting",
    short: "1 · Recruit",
    audience: "First email to a Senior Blockchain Developer.",
  },
  {
    id: 2,
    label: "Application link",
    short: "2 · Apply",
    audience: "They replied to the recruiting email.",
  },
  {
    id: 3,
    label: "Technical call",
    short: "3 · Technical",
    audience: "They replied to the application-link email.",
  },
  {
    id: 4,
    label: "Project manager call",
    short: "4 · PM call",
    audience: "Hired after the technical call.",
  },
];

export type EmailTemplate = {
  id: string;
  step: TemplateStep;
  name: string;
  subject: string;
  body: string;
  category: string;
  description: string;
  placeholders: string[];
  isDefault?: boolean;
  updatedAt: string;
};