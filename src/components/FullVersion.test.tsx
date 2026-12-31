import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FakeStore } from '../test/fakeStore';
import { FullVersion } from './FullVersion';

const SALE = { price: 199000, bankBin: '970436', bankName: 'Ngân hàng Thử', accountNumber: '1234567', accountName: 'NGUOI THU' };
const DEMO = { full: false, blocked: false, known: true };
const show = (store: FakeStore | null, access = DEMO) => render(<FullVersion uid="abc" access={access} store={store} />);
const qr = () => screen.queryByRole('img', { name: /Mã QR/ });

describe('FullVersion', () => {
  it('a demo account sees price, QR, bank details and the note with its code; the code is registered', async () => {
    const s = new FakeStore();
    s.sale = SALE;
    show(s);
    expect(await screen.findByText('199.000 ₫')).toBeInTheDocument();
    expect(qr()).toBeInTheDocument();
    for (const t of ['Ngân hàng Thử', '1234567', 'NGUOI THU']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText('Nội dung chuyển khoản').nextElementSibling).toHaveTextContent('XHCBA7816BF');
    expect(screen.getByText(/sau khi quản trị viên xác nhận/)).toBeInTheDocument();
    expect(s.codes).toEqual({ BA7816BF: 'abc' });
  });

  it('without sale settings it shows only the code', async () => {
    show(new FakeStore());
    expect(await screen.findByText(/Chưa mở bán/)).toBeInTheDocument();
    expect(screen.getByText('XHCBA7816BF')).toBeInTheDocument();
    expect(qr()).toBeNull();
  });

  it('no QR when the code could not be registered: the payment could not be matched', async () => {
    const s = new FakeStore();
    s.sale = SALE;
    s.registerCode = async () => { throw new Error('denied'); };
    show(s);
    expect(await screen.findByRole('alert')).toHaveTextContent(/kết nối mạng/);
    expect(qr()).toBeNull();
    expect(screen.queryByText('199.000 ₫')).toBeNull();
  });

  it('a blocked account is told so and cannot pay', async () => {
    const s = new FakeStore();
    s.sale = SALE;
    show(s, { ...DEMO, blocked: true });
    expect(await screen.findByText('XHCBA7816BF')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản đang bị khóa.')).toBeInTheDocument();
    expect(qr()).toBeNull();
  });

  it('a full account sees that it is full, and no price', async () => {
    const s = new FakeStore();
    s.sale = SALE;
    show(s, { ...DEMO, full: true });
    expect(await screen.findByText('XHCBA7816BF')).toBeInTheDocument();
    expect(screen.getByText(/Bản đầy đủ/)).toBeInTheDocument();
    expect(screen.queryByText('199.000 ₫')).toBeNull();
  });

  it('does not offer to pay when access could not be checked: it may be paid already', async () => {
    const s = new FakeStore();
    s.sale = SALE;
    show(s, { ...DEMO, known: false });
    expect(await screen.findByText(/Chưa kiểm tra được/)).toBeInTheDocument();
    expect(qr()).toBeNull();
  });
});
