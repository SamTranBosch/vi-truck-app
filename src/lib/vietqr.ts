/** What a parent pays and where to. Kept in the database (settings/sale), never in this public repository. */
export interface Sale {
  /** Vietnamese đồng */
  price: number;
  /** the bank's 6-digit number at NAPAS */
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

/** Complete and sensible settings, or null. firestore.rules checks the same. */
export function parseSale(raw: unknown): Sale | null {
  const d = (raw ?? {}) as Partial<Sale>;
  const name = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 60;
  if (!Number.isInteger(d.price) || d.price! <= 0 || d.price! >= 1e9) return null;
  if (!/^\d{6}$/.test(d.bankBin ?? '') || !/^[0-9A-Za-z]{1,19}$/.test(d.accountNumber ?? '')) return null;
  if (!name(d.bankName) || !name(d.accountName)) return null;
  return { price: d.price!, bankBin: d.bankBin!, bankName: d.bankName, accountNumber: d.accountNumber!, accountName: d.accountName };
}

export const formatPrice = (price: number) => `${String(price).replace(/\B(?=(\d{3})+$)/g, '.')} ₫`;

/** CRC-16/CCITT-FALSE, as EMVCo QR codes use it. */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (const ch of s) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;

/** Text of a VietQR code (EMVCo, NAPAS transfer to an account) that fills in bank, account, amount and note. */
export function vietQr(s: Sale, note: string): string {
  const account = field('00', 'A000000727') + field('01', field('00', s.bankBin) + field('01', s.accountNumber)) + field('02', 'QRIBFTTA');
  const body =
    field('00', '01') + field('01', '12') + field('38', account) + field('53', '704') + field('54', String(s.price)) + field('58', 'VN') +
    field('62', field('08', note)) + '6304';
  return body + crc16(body);
}
