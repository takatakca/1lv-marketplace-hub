import {
  applyCartChange,
  CART_STORAGE_KEY,
  isLiveProductId,
  restoreCartItems,
  type CartChange,
  type CartItem,
} from "@/lib/cart-model";
import {
  GUEST_MERGE_STORAGE_KEY,
  makeGuestMergeAttempt,
  parseGuestMergeAttempt,
  remainingGuestLines,
  type GuestMergeAttempt,
} from "@/lib/cart-merge-intent";

function readSnapshot() {
  const raw = localStorage.getItem(CART_STORAGE_KEY);
  if (raw === null) return { items: [], original: [], appliedMergeId: null };
  const value = JSON.parse(raw);
  if (Array.isArray(value))
    return { items: restoreCartItems(value), original: value, appliedMergeId: null };
  if (
    value?.version === 2 &&
    Array.isArray(value.items) &&
    typeof value.appliedMergeId === "string"
  ) {
    return {
      items: restoreCartItems(value.items),
      original: value.items as unknown[],
      appliedMergeId: value.appliedMergeId as string,
    };
  }
  throw new Error("Saved guest cart cannot be recovered safely.");
}

function writeSnapshot(items: unknown[], appliedMergeId: string | null) {
  localStorage.setItem(
    CART_STORAGE_KEY,
    JSON.stringify(appliedMergeId === null ? items : { version: 2, items, appliedMergeId }),
  );
}

export function readGuestCart(): CartItem[] {
  return readSnapshot().items;
}

export async function changeGuestCart(change: CartChange) {
  const apply = () => {
    const { items, appliedMergeId } = readSnapshot();
    const changed =
      change.kind === "add"
        ? change.item.lineId
        : change.kind === "set"
          ? change.lineId
          : undefined;
    const next = applyCartChange(items, change).map((item) =>
      changed === item.lineId && navigator.locks && typeof crypto.randomUUID === "function"
        ? { ...item, guestRevision: crypto.randomUUID() }
        : item,
    );
    writeSnapshot(next, appliedMergeId);
    return next;
  };
  return navigator.locks ? navigator.locks.request(CART_STORAGE_KEY, apply) : apply();
}

type PaidGuestLine = {
  product_id: string;
  variant_id: string | null;
  quantity: number;
  guest_revision: string;
};

/** Call only with list_paid_guest_cart_lines results. No inferred SKU matches. */
export async function reconcilePaidGuestCart(lines: PaidGuestLine[], isCurrent: () => boolean) {
  if (!navigator.locks || !Array.isArray(lines) || !lines.length || lines.length > 100)
    return false;
  return navigator.locks.request(CART_STORAGE_KEY, () => {
    if (!isCurrent() || localStorage.getItem(GUEST_MERGE_STORAGE_KEY) !== null) return false;
    const { items, original, appliedMergeId } = readSnapshot();
    // A malformed or duplicate line must not disappear during normalization.
    if (
      items.length !== original.length ||
      items.some((item, index) => {
        const raw = original[index] as CartItem;
        return (
          raw.lineId !== item.lineId || raw.qty !== item.qty || raw.variantId !== item.variantId
        );
      })
    )
      return false;
    const remaining = original.filter((_, index) => {
      const item = items[index];
      return (
        !item.guestRevision ||
        !isLiveProductId(item.productId) ||
        !lines.some(
          (line) =>
            line.guest_revision === item.guestRevision &&
            line.product_id === item.productId &&
            line.variant_id === (item.variantId ?? null) &&
            line.quantity === item.qty,
        )
      );
    });
    if (remaining.length === items.length) return false;
    writeSnapshot(remaining, appliedMergeId);
    return true;
  });
}

/** Every tab reads the durable cart inside the same lock, including retries. */
export async function reconcileGuestCart(
  accountId: string,
  send: (attempt: GuestMergeAttempt) => Promise<void>,
  isCurrent: () => boolean,
) {
  if (!navigator.locks) {
    if (!localStorage.getItem(GUEST_MERGE_STORAGE_KEY) && !readGuestCart().length) return;
    throw new Error("This browser cannot safely transfer a shared guest cart.");
  }
  await navigator.locks.request(CART_STORAGE_KEY, async () => {
    if (!isCurrent()) return;
    const snapshot = readSnapshot();
    const raw = localStorage.getItem(GUEST_MERGE_STORAGE_KEY);
    if (raw !== null) {
      const parsed = parseGuestMergeAttempt(JSON.parse(raw));
      if (!parsed) throw new Error("Saved guest merge cannot be recovered safely.");
      if (snapshot.appliedMergeId === parsed.mergeId) {
        // A previous transfer finished before the tab could remove its journal.
        localStorage.removeItem(GUEST_MERGE_STORAGE_KEY);
      } else {
        if (parsed.accountId !== accountId) {
          throw new Error("Sign in with the account that started this cart transfer.");
        }
        await finish(parsed);
        return;
      }
    }
    if (!snapshot.items.length) return;
    const attempt = makeGuestMergeAttempt(accountId, snapshot.items, crypto.randomUUID());
    if (!attempt.lines.length) return;
    localStorage.setItem(GUEST_MERGE_STORAGE_KEY, JSON.stringify(attempt));
    await finish(attempt);

    async function finish(pending: GuestMergeAttempt) {
      await send(pending);
      const items = remainingGuestLines(readGuestCart(), pending);
      // Persist consumption and its acknowledgement in one atomic write.
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({
          version: 2,
          items,
          appliedMergeId: pending.mergeId,
        }),
      );
      localStorage.removeItem(GUEST_MERGE_STORAGE_KEY);
    }
  });
}
