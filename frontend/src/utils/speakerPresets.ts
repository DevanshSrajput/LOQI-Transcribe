export interface SpeakerPreset {
  id: string;
  label: string;
  names: string[];
  builtin?: boolean;
}

const STORAGE_KEY = "loqi-speaker-presets";

export const BUILTIN_PRESETS: SpeakerPreset[] = [
  {
    id: "builtin_sales",
    label: "Sales Call (SalesPerson, Customer)",
    names: ["SalesPerson", "Customer"],
    builtin: true,
  },
  {
    id: "builtin_interview",
    label: "Interview (Interviewer, Candidate)",
    names: ["Interviewer", "Candidate"],
    builtin: true,
  },
];

export function loadSpeakerPresets(): SpeakerPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return BUILTIN_PRESETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return BUILTIN_PRESETS;
    const custom = parsed.filter(
      (p): p is SpeakerPreset =>
        Boolean(p && typeof p.id === "string" && typeof p.label === "string" && Array.isArray(p.names)),
    );
    return [...BUILTIN_PRESETS, ...custom];
  } catch {
    return BUILTIN_PRESETS;
  }
}

export function saveCustomPreset(label: string, names: string[]): SpeakerPreset[] {
  const cleanLabel = label.trim();
  const cleanNames = names.map((n) => n.trim()).filter(Boolean);
  const existing = loadSpeakerPresets().filter((p) => !p.builtin);
  if (!cleanLabel || cleanNames.length === 0) {
    return [...BUILTIN_PRESETS, ...existing];
  }
  const next: SpeakerPreset[] = [
    ...existing,
    { id: `custom_${Date.now()}`, label: cleanLabel, names: cleanNames, builtin: false },
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return [...BUILTIN_PRESETS, ...next];
}

export function deleteCustomPreset(id: string): SpeakerPreset[] {
  const next = loadSpeakerPresets().filter((p) => !p.builtin && p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return [...BUILTIN_PRESETS, ...next];
}
