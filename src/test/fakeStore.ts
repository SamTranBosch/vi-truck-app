import { accountCode, applyAction, NO_ACCESS, type Access, type Action } from '../lib/access';
import type { AccessStore, HistoryEntry } from '../lib/accessStore';
import type { Sale } from '../lib/vietqr';

/** The access part of the database, in memory. `me` is the signed-in account. */
export class FakeStore implements AccessStore {
  access: Record<string, Partial<Access>> = {};
  /** what an account without a record has */
  otherwise: Partial<Access> = {};
  history: Record<string, HistoryEntry[]> = {};
  codes: Record<string, string> = {};
  sale: Sale | null = null;
  me = 'boss';
  down = false;
  private up() {
    if (this.down) throw new Error('offline');
  }
  async readAccess(uid: string): Promise<Access> {
    this.up();
    return { ...NO_ACCESS, ...(this.access[uid] ?? this.otherwise) };
  }
  async registerCode(uid: string, code: string) {
    this.up();
    if (code !== (await accountCode(uid))) throw new Error('not the code of this account');
    this.codes[code] = uid;
  }
  async readSale() {
    this.up();
    return this.sale;
  }
  async saveSale(s: Sale) {
    this.up();
    this.sale = s;
  }
  async findAccount(code: string) {
    this.up();
    const uid = this.codes[code];
    return uid ? { uid, access: await this.readAccess(uid), history: this.history[uid] ?? [] } : null;
  }
  async changeAccess(uid: string, action: Action) {
    this.up();
    const was = await this.readAccess(uid);
    this.access[uid] = { ...was, ...applyAction(was, action) };
    this.history[uid] = [{ action, by: this.me, at: Date.UTC(2027, 0, 2, 3) }, ...(this.history[uid] ?? [])];
  }
}
