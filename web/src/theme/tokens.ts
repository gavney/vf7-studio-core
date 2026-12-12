export const designTokens = {
  brand: {
    name: 'Сбер Игры',
    accent: '#21A038',
    accentHover: '#1B872E',
    accentSoft: '#E9F7EC',
    accentBorder: '#A5E0B1',
  },
  surface: {
    canvas: '#F5F5F5',
    panel: '#FFFFFF',
    recessed: '#EDEDED',
    stage: '#141414',
    stageElevated: '#262626',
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
