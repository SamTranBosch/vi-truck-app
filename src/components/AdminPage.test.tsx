import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { accountCode } from '../lib/access';
import { FakeStore } from '../test/fakeStore';
import { AdminPage } from './AdminPage';

let s: FakeStore;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const state = () => screen.getByRole('region', { name: 'Tài khoản tìm thấy' });
async function find(code: string) {
  fireEvent.change(screen.getByLabelText('Mã tài khoản'), { target: { value: code } });
  fireEvent.click(button('Tìm'));
}

beforeEach(() => {
  s = new FakeStore();
  s.codes = { BA7816BF: 'abc' };
  render(<AdminPage uid="boss" store={s} onClose={() => {}} />);
});

describe('AdminPage', () => {
  it('finds an account by its code as people type it, and marks it as paid', async () => {
    await find(' xhc ba78 16bf ');
    await waitFor(() => expect(state()).toHaveTextContent('Bản dùng thử'));
    fireEvent.click(button('Đã thanh toán'));
    await waitFor(() => expect(state()).toHaveTextContent('Bản đầy đủ (đã thanh toán)'));
    expect(s.access.abc).toMatchObject({ grant: 'paid', blocked: false });
    const row = within(screen.getByRole('list', { name: 'Lịch sử' })).getByRole('listitem');
    expect(row).toHaveTextContent('Đã thanh toán');
    expect(row).toHaveTextContent(/bởi XHC[0-9A-F]{8}/);
    expect(row).toHaveTextContent('2027');
  });

  it('says so when the code is unknown or not a code', async () => {
    await find('00000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy');
    await find('hello');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Mã gồm 8 ký tự'));
  });

  it('blocks only after a confirmation, keeps the payment, and unblocks', async () => {
    s.access.abc = { grant: 'paid' };
    await find('BA7816BF');
    await screen.findByRole('region', { name: 'Tài khoản tìm thấy' });
    fireEvent.click(button('Chặn'));
    expect(s.access.abc.blocked).toBeFalsy();
    fireEvent.click(button('Chắc chắn chặn?'));
    await waitFor(() => expect(state()).toHaveTextContent('Đang bị chặn'));
    expect(s.access.abc).toMatchObject({ grant: 'paid', blocked: true });
    fireEvent.click(button('Bỏ chặn'));
    await waitFor(() => expect(state()).toHaveTextContent('Bản đầy đủ (đã thanh toán)'));
  });

  it('an admin cannot block their own account and lose this page', async () => {
    const code = await accountCode('boss');
    s.codes[code] = 'boss';
    await find(code);
    await waitFor(() => expect(state()).toHaveTextContent('Đây là tài khoản của bạn'));
    expect(screen.queryByRole('button', { name: 'Chặn' })).toBeNull();
  });

  it('removes only after a confirmation', async () => {
    s.access.abc = { grant: 'free' };
    await find('BA7816BF');
    await screen.findByRole('region', { name: 'Tài khoản tìm thấy' });
    fireEvent.click(button('Thu hồi'));
    expect(s.access.abc.grant).toBe('free');
    fireEvent.click(button('Chắc chắn thu hồi?'));
    await waitFor(() => expect(state()).toHaveTextContent('Bản dùng thử'));
  });

  it('a failed change shows an error and the old state', async () => {
    await find('BA7816BF');
    await screen.findByRole('region', { name: 'Tài khoản tìm thấy' });
    s.changeAccess = async () => { throw new Error('denied'); };
    fireEvent.click(button('Cấp miễn phí'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được');
    expect(state()).toHaveTextContent('Bản dùng thử');
  });

  it('saves price and bank details, and refuses incomplete ones', async () => {
    const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await waitFor(() => expect(button('Lưu giá và ngân hàng')).toBeEnabled());
    fireEvent.click(button('Lưu giá và ngân hàng'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy điền đủ');
    type('Giá (đồng)', '199.000');
    type('Mã BIN ngân hàng (6 số)', '970436');
    type('Tên ngân hàng', 'Ngân hàng Thử');
    type('Số tài khoản', '123 4567');
    type('Tên chủ tài khoản', 'NGUOI THU');
    fireEvent.click(button('Lưu giá và ngân hàng'));
    await waitFor(() => expect(s.sale).toEqual({ price: 199000, bankBin: '970436', bankName: 'Ngân hàng Thử', accountNumber: '1234567', accountName: 'NGUOI THU' }));
    expect(screen.getByRole('status')).toHaveTextContent('199.000 ₫');
    type('Giá (đồng)', '199000.00'); // not 19,900,000
    fireEvent.click(button('Lưu giá và ngân hàng'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hãy điền đủ');
    expect(s.sale!.price).toBe(199000);
  });
});
