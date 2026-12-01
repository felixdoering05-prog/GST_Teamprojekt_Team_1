// Wählbare Schriftarten für die Oberfläche. Alle stehen unter der SIL Open Font License und werden mit der Website
// ausgeliefert (@fontsource), es geht keine Anfrage an fremde Server. Geladen wird nur die gewählte Schrift.
export const FONTS = [
  { value: 'standard', label: 'Standard · Inter' },
  { value: 'atkinson', label: 'Atkinson Hyperlegible · besonders gut lesbar' },
  { value: 'lexend', label: 'Lexend · ruhig und breit' },
  { value: 'serif', label: 'Source Serif 4 · mit Serifen' },
];

const SANS = 'ui-sans-serif, system-ui, sans-serif';
const FAMILIES = {
  atkinson: `'Atkinson Hyperlegible', ${SANS}`,
  lexend: `'Lexend', ${SANS}`,
  serif: "'Source Serif 4', ui-serif, Georgia, serif",
};

const LOADERS = {
  atkinson: () => Promise.all([
    import('@fontsource/atkinson-hyperlegible/400.css'),
    import('@fontsource/atkinson-hyperlegible/700.css'),
  ]),
  lexend: () => Promise.all([
    import('@fontsource/lexend/400.css'), import('@fontsource/lexend/500.css'),
    import('@fontsource/lexend/600.css'), import('@fontsource/lexend/700.css'),
  ]),
  serif: () => Promise.all([
    import('@fontsource/source-serif-4/400.css'), import('@fontsource/source-serif-4/500.css'),
    import('@fontsource/source-serif-4/600.css'), import('@fontsource/source-serif-4/700.css'),
  ]),
};

const VARIABLES = ['--font-body', '--font-heading', '--font-display'];

/** Setzt die Schrift für Fließtext und Überschriften; Zahlen in Monospace bleiben unverändert. */
export function applyFont(font) {
  const style = document.documentElement.style;
  const family = FAMILIES[font];
  if (!family) { VARIABLES.forEach(name => style.removeProperty(name)); return; }
  VARIABLES.forEach(name => style.setProperty(name, family));
  LOADERS[font]().catch(() => { /* Ohne Schriftdatei greift die Ersatzschrift aus dem Stack. */ });
}
