import { useEffect, useSyncExternalStore } from 'react';
import { FREE_ENTITLEMENT, type BillingProvider, type Entitlement } from './BillingProvider';
import { MockBilling } from './MockBilling';
import { planOf } from '../config/plans';

/** Здесь на этапе 2 выбирается провайдер под площадку (Telegram / RuStore / сайт). */
export const billing: BillingProvider = new MockBilling();

let ent: Entitlement = FREE_ENTITLEMENT;
const subs = new Set<() => void>();
export async function refreshEntitlement() {
  ent = await billing.getEntitlement();
  subs.forEach((f) => f());
  return ent;
}
refreshEntitlement();

export function useEntitlement() {
  const e = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => ent,
  );
  useEffect(() => {
    refreshEntitlement();
  }, []);
  return { ent: e, isPro: e.isPro, plan: planOf(e.isPro) };
}
