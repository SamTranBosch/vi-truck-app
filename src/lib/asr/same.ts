/** Do two Vietnamese texts sound the same? Spelling differs more than sound does: "gi" / "d", "s" / "x", "ngh" / "ng". */
const TONES: Record<string, string> = { '\u0300': 'huyen', '\u0301': 'sac', '\u0309': 'hoi', '\u0303': 'nga', '\u0323': 'nang' };

export const plainWords = (text: string) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

function sound(word: string, northern: boolean): string {
  let tone = '';
  let s = word.normalize('NFD').replace(/[\u0300\u0301\u0309\u0303\u0323]/g, (m) => { tone = TONES[m]; return ''; }).normalize('NFC');
  // a bare vần such as "ât" is read "ất"
  if (!tone && /(p|t|c|ch)$/.test(s) && s.length > 1) tone = 'sac';
  if (!northern && tone === 'nga') tone = 'hoi'; // one tone in the South
  s = s
    .replace(/^ngh/, 'ng').replace(/^gh/, 'g').replace(/^k(?!h)/, 'c').replace(/^tr/, 'ch').replace(/^s/, 'x')
    .replace(/^gi(?=[aăâeêoôơuư])/, 'd').replace(/^gi/, 'di')
    .replace(/^([^aâu]?|[^aâu]{2}|qu)y$/, '$1i');
  if (northern) s = s.replace(/^r/, 'd');
  return `${s}|${tone}`;
}

export function soundsLike(a: string, b: string, northern = false): boolean {
  const all = (t: string) => plainWords(t).map((w) => sound(w, northern)).join(' ');
  return all(a) === all(b);
}

/** For a vần alone ("âp"): the recogniser only knows whole words and hears a consonant in front of it ("cấp"). */
export function sameRhyme(heard: string, rhyme: string, northern = false): boolean {
  const [h, r] = [plainWords(heard), plainWords(rhyme)];
  if (h.length !== 1 || r.length !== 1) return false;
  const bare = (w: string) => sound(w, northern).replace(/^[bcdđfghklmnpqrstvx]+/, '');
  const own = sound(r[0], northern);
  return own === bare(r[0]) && own === bare(h[0]);
}

/** Which part (0..1) of the words of `text` was heard, in any order. */
export function shareHeard(text: string, heard: string, northern = false): number {
  const left = plainWords(heard).map((w) => sound(w, northern));
  const words = plainWords(text).map((w) => sound(w, northern));
  const found = words.filter((w) => {
    const i = left.indexOf(w);
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  });
  return words.length ? found.length / words.length : 0;
}
