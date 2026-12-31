import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { NO_ACCESS, type Access } from './access';
import type { Backend } from './account';
import { useAccess } from './useAccess';

beforeEach(() => localStorage.clear());

it('holds a change while a lesson or its celebration is on screen, and says that one is waiting', async () => {
  let answer: Access = { ...NO_ACCESS, grant: 'paid' };
  const backend = { readAccess: async () => answer } as unknown as Backend;
  const { result, rerender } = renderHook(({ busy }) => useAccess('an', backend, busy), { initialProps: { busy: false } });
  await act(async () => {});
  expect(result.current).toMatchObject({ full: true, waiting: false });
  rerender({ busy: true });
  answer = { ...answer, blocked: true };
  await act(async () => { window.dispatchEvent(new Event('online')); });
  expect(result.current).toMatchObject({ full: true, blocked: false, waiting: true });
  rerender({ busy: false });
  expect(result.current).toMatchObject({ full: false, blocked: true, waiting: false });
});

it('a slow old answer does not replace a newer one', async () => {
  const pending: ((a: Access) => void)[] = [];
  const backend = { readAccess: () => new Promise<Access>((r) => pending.push(r)) } as unknown as Backend;
  const { result } = renderHook(() => useAccess('an', backend, false));
  act(() => { window.dispatchEvent(new Event('online')); });
  await act(async () => pending[1]({ ...NO_ACCESS, grant: 'free' }));
  await act(async () => pending[0](NO_ACCESS));
  expect(result.current.full).toBe(true);
});
