export type Theme = 'day' | 'night';

/** Browser bar colour per theme; the same as --sky in styles.css. */
const BAR: Record<Theme, string> = { day: '#BFE4F2', night: '#141C36' };

/** Switches the colours: styles.css has the tokens of each theme under :root[data-theme]. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
}
