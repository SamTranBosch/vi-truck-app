/** Play / back arrows as drawings: as text ("▶") every browser picks its own font or emoji, size and position. */
export function Arrow({ back = false, double = false }: { back?: boolean; double?: boolean }) {
  const one = 'M5 3.6v12.8a1 1 0 0 0 1.5.86l10.6-6.4a1 1 0 0 0 0-1.72L6.5 2.74A1 1 0 0 0 5 3.6z';
  return (
    <svg className={`arrow${back ? ' back' : ''}`} viewBox={double ? '0 0 34 20' : '0 0 20 20'} aria-hidden="true" focusable="false">
      <path d={one} />
      {double && <path d={one} transform="translate(14 0)" />}
    </svg>
  );
}
