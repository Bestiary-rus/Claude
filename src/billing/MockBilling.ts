/** Заглушка оплаты для этапа 1: «покупка» мгновенная и бесплатная, хранится в localStorage. */
import { PRICES } from '../config/plans';
import { FREE_ENTITLEMENT, type BillingProvider, type Entitlement, type PurchaseRequest } from './BillingProvider';

const KEY = 'speech-trainer:mock-billing:v1';

function read(): Entitlement {
  try {
    const e = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Entitlement | null;
    if (!e) return FREE_ENTITLEMENT;
    if (e.expiresAt && e.expiresAt < Date.now()) {
      if (e.autoRenew && e.productId) {
        // имитация продления
        const p = PRICES.find((x) => x.id === e.productId)!;
        const next = addMonths(e.expiresAt, p.periodMonths);
        const renewed = { ...e, expiresAt: next };
        write(renewed);
        return renewed;
      }
      return FREE_ENTITLEMENT;
    }
    return e;
  } catch {
    return FREE_ENTITLEMENT;
  }
}
function write(e: Entitlement) {
  localStorage.setItem(KEY, JSON.stringify(e));
}
export function addMonths(ts: number, months: number) {
  const d = new Date(ts);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

export class MockBilling implements BillingProvider {
  readonly name = 'Тестовая оплата';
  readonly isMock = true;

  async getEntitlement() {
    return read();
  }

  async purchase(req: PurchaseRequest) {
    const p = PRICES.find((x) => x.id === req.productId);
    if (!p) throw new Error('Неизвестный тариф');
    const e: Entitlement = {
      isPro: true,
      expiresAt: addMonths(Date.now(), p.periodMonths),
      autoRenew: req.autoRenewConsent,
      productId: p.id,
      source: 'mock',
    };
    write(e);
    return e;
  }

  async cancelAutoRenew() {
    const e = { ...read(), autoRenew: false };
    if (e.isPro) write(e);
    return e;
  }

  async restore() {
    return read();
  }

  /** Только для тестов: переключатель Pro без «покупки». */
  setTestPro(on: boolean) {
    if (on) write({ isPro: true, expiresAt: null, autoRenew: false, productId: null, source: 'mock-toggle' });
    else localStorage.removeItem(KEY);
  }
}
