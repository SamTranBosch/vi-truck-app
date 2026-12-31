import { describe, expect, it } from 'vitest';
import { crc16, formatPrice, parseSale, vietQr, type Sale } from './vietqr';

const SALE: Sale = { price: 199000, bankBin: '970436', bankName: 'Ngân hàng Thử', accountNumber: '1234567', accountName: 'NGUOI THU' };

/** Reads "id, length, value" fields back. */
function fields(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < s.length; ) {
    const n = Number(s.slice(i + 2, i + 4));
    out[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + n);
    i += 4 + n;
  }
  return out;
}

describe('bank transfer QR', () => {
  it('uses CRC-16/CCITT-FALSE', () => expect(crc16('123456789')).toBe('29B1'));

  it('holds the bank, the account, the amount and the note', () => {
    const text = vietQr(SALE, 'XHCBA7816BF');
    const f = fields(text);
    expect(f['54']).toBe('199000');
    expect(f['53']).toBe('704');
    expect(f['58']).toBe('VN');
    expect(fields(f['62'])['08']).toBe('XHCBA7816BF');
    const napas = fields(f['38']);
    expect(napas['00']).toBe('A000000727');
    expect(napas['02']).toBe('QRIBFTTA');
    expect(fields(napas['01'])).toEqual({ '00': '970436', '01': '1234567' });
    expect(f['63']).toBe(crc16(text.slice(0, -4)));
  });

  it('writes the price the Vietnamese way', () => expect(formatPrice(199000)).toBe('199.000 ₫'));

  it('accepts complete sale settings only', () => {
    expect(parseSale({ ...SALE })).toEqual(SALE);
    for (const bad of [null, {}, { ...SALE, price: 0 }, { ...SALE, price: 1.5 }, { ...SALE, price: 1e9 }, { ...SALE, bankBin: '97' }, { ...SALE, accountNumber: '12 34' }, { ...SALE, accountName: ' ' }, { ...SALE, bankName: 'x'.repeat(61) }])
      expect(parseSale(bad)).toBeNull();
  });
});
