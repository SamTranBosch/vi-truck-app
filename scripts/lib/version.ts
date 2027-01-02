/** "0.10.0" is higher than "0.9.3". Only plain x.y.z versions are accepted. */
export function isHigher(next: string, base: string): boolean {
  const parts = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null);
  const [n, b] = [parts(next), parts(base)];
  if (!n || !b) return false;
  const i = n.findIndex((x, k) => x !== b[k]);
  return i >= 0 && n[i] > b[i];
}
