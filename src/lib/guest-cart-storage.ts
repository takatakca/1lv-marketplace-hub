import {
  applyCartChange, CART_STORAGE_KEY, restoreCartItems, type CartChange, type CartItem,
} from "@/lib/cart-model";
import {
  GUEST_MERGE_STORAGE_KEY, makeGuestMergeAttempt, parseGuestMergeAttempt,
  remainingGuestLines, type GuestMergeAttempt,
} from "@/lib/cart-merge-intent";

function readSnapshot() {
  const raw = localStorage.getItem(CART_STORAGE_KEY);
  if (raw === null) return { items: [], appliedMergeId: null };
  const value = JSON.parse(raw);
  if (Array.isArray(value)) return { items: restoreCartItems(value), appliedMergeId: null };
  if (value?.version === 2 && Array.isArray(value.items) && typeof value.appliedMergeId === "string") {
    return { items: restoreCartItems(value.items), appliedMergeId: value.appliedMergeId as string };
  }
  throw new Error("Saved guest cart cannot be recovered safely.");
}

export function readGuestCart(): CartItem[] {
  return readSnapshot().items;
}

export async function changeGuestCart(change: CartChange) {
  const apply = () => {
    const { items, appliedMergeId } = readSnapshot();
    const next = applyCartChange(items, change);
    if (appliedMergeId) {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ version: 2, items: next, appliedMergeId }));
    } else {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  };
  return navigator.locks ? navigator.locks.request(CART_STORAGE_KEY, apply) : apply();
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
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({
        version: 2, items, appliedMergeId: pending.mergeId,
      }));
      localStorage.removeItem(GUEST_MERGE_STORAGE_KEY);
    }
  });
}
