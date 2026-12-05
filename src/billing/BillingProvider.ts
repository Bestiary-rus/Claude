/**
 * Интерфейс оплаты. Этап 1 — MockBilling (всё локально, ничего не списывается).
 * Этап 2 — TelegramStarsBilling / RuStoreBilling / WebBilling с проверкой на сервере.
 */
import type { PriceOption } from '../config/plans';

export interface Entitlement {
  isPro: boolean;
  /** До какого момента оплачено (мс), null — нет подписки. */
  expiresAt: number | null;
  autoRenew: boolean;
  productId: PriceOption['id'] | null;
  /** Источник: 'mock', 'telegram-stars', 'rustore', 'web'. */
  source: string;
}

export interface PurchaseRequest {
  productId: PriceOption['id'];
  /** Пользователь явно согласился на автопродление (галочка, по умолчанию выключена). */
  autoRenewConsent: boolean;
}

export interface BillingProvider {
  readonly name: string;
  /** Тестовая заглушка? Тогда интерфейс показывает плашку «тестовый режим». */
  readonly isMock: boolean;
  getEntitlement(): Promise<Entitlement>;
  purchase(req: PurchaseRequest): Promise<Entitlement>;
  /** Отключить автопродление. Доступ сохраняется до конца оплаченного периода. */
  cancelAutoRenew(): Promise<Entitlement>;
  /** Восстановить покупки (для магазинов приложений). */
  restore(): Promise<Entitlement>;
}

export const FREE_ENTITLEMENT: Entitlement = { isPro: false, expiresAt: null, autoRenew: false, productId: null, source: 'none' };
