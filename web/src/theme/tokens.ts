export const designTokens = {
  brand: {
    name: 'Сбер Игры',
    accent: '#1E823A',
    accentHover: '#176B2F',
    accentSoft: '#EBF5EE',
    accentBorder: '#B9DFC4',
  },
  surface: {
    canvas: '#F4F4F2',
    panel: '#F9F8F6',
    recessed: '#ECECE8',
    stage: '#1C1C1A',
    stageElevated: '#262623',
  },
  border: {
    subtle: '#E2E2DC',
    strong: '#CFCFC7',
    dark: '#343430',
  },
  text: {
    primary: '#141413',
    secondary: '#575752',
    muted: '#82827B',
    inverse: '#F9F8F6',
  },
  radius: {
    control: '6px',
    badge: '4px',
    container: '8px',
  },
  typography: {
    sans: "'Inter', system-ui, -apple-system, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  },
} as const;

export type DesignTokens = typeof designTokens;
