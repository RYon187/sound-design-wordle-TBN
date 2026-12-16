export interface ThemeColors {
  background_color: string;
  background_color_secondary: string;
  primary_text: string;
  primary_text_link: string;
}

const themeProperties: Array<[keyof ThemeColors, string]> = [
  ['background_color', '--background-color'],
  ['background_color_secondary', '--background-color-secondary'],
  ['primary_text', '--primary-text'],
  ['primary_text_link', '--primary-text-link'],
];

export function applyTheme(colors: ThemeColors) {
  for (const [property] of themeProperties) {
    if (!/^#[\da-f]{6}$/i.test(colors[property])) {
      throw new Error(`Invalid theme color: ${property}`);
    }
  }

  const rootStyle = document.documentElement.style;

  for (const [property, cssVariable] of themeProperties) {
    rootStyle.setProperty(cssVariable, colors[property]);
  }
}

export function resetTheme() {
  const rootStyle = document.documentElement.style;

  for (const [, cssVariable] of themeProperties) {
    rootStyle.removeProperty(cssVariable);
  }
}
