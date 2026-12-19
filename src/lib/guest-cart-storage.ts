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

// A Web Lock alone does not guarantee that another renderer's localStorage
// cache reflects the preceding writer. Keep the cart AND its pending RPC
// receipt in one transactional IndexedDB record; never read a mirror to mutate.
const DB_NAME = "1lvca-guest-cart";
const STORE = "cart";
const STATE_KEY = "state";
const MIGRATED_KEY = "1lvca:guest-cart:idb-v1";
const SIGNAL_KEY = "1lvca:guest-cart:changed";
const CHANNEL = "1lvca:guest-cart:v2";

type GuestState = {
  version: 1;
  original: unknown[];
  appliedMergeId: string | null;
  pending: GuestMergeAttempt | null;
  // Track only the submitted units still visible in this cart. The attempt
  // itself is immutable, even after a remove, clear or quantity reduction.
  pendingVisible: { lineId: string; qty: number }[];
  // Keep the exact legacy inputs for recovery; old clients must not write
  // to them after migration. Do not silently reimport or erase either key.
  legacyCart: string | null;
  legacyMerge: string | null;
};
type Edit<T> = { value: T; next?: GuestState };

function visiblePending(original: unknown[], pending: GuestMergeAttempt | null) {
  const quantities = new Map(restoreCartItems(original).map((item) => [item.lineId, item.qty]));
  return (pending?.lines ?? []).map((line) => ({
    lineId: line.lineId,
    qty: Math.min(line.qty, quantities.get(line.lineId) ?? 0),
  }));
}

function importLegacy(): GuestState {
  if (localStorage.getItem(MIGRATED_KEY) !== null)
    throw new Error("Saved guest cart database is missing after migration.");
  const legacyCart = localStorage.getItem(CART_STORAGE_KEY);
  const legacyMerge = localStorage.getItem(GUEST_MERGE_STORAGE_KEY);
  const raw = legacyCart === null ? [] : JSON.parse(legacyCart);
  let original: unknown[];
  let appliedMergeId: string | null = null;
  if (Array.isArray(raw)) {
    original = raw;
  } else if (raw?.version === 2 && Array.isArray(raw.items) &&
      typeof raw.appliedMergeId === "string") {
    original = raw.items;
    appliedMergeId = raw.appliedMergeId;
  } else {
    throw new Error("Saved guest cart cannot be recovered safely.");
  }
  const pending = legacyMerge === null ? null : parseGuestMergeAttempt(JSON.parse(legacyMerge));
  if (legacyMerge !== null && pending === null)
    throw new Error("Saved guest merge cannot be recovered safely.");
  const active = pending?.mergeId === appliedMergeId ? null : pending;
  return {
    version: 1, original, appliedMergeId,
    pending: active,
    pendingVisible: visiblePending(original, active),
    legacyCart, legacyMerge,
  };
}

function validateState(value: unknown): GuestState {
  const state = value as Partial<GuestState> | null | undefined;
  if (!state || state.version !== 1 || !Array.isArray(state.original) ||
      (state.appliedMergeId !== null && typeof state.appliedMergeId !== "string") ||
      (state.legacyCart !== null && typeof state.legacyCart !== "string") ||
      (state.legacyMerge !== null && typeof state.legacyMerge !== "string") ||
      (state.pending !== null && !parseGuestMergeAttempt(state.pending))) {
    throw new Error("Saved guest cart database cannot be recovered safely.");
  }
  const attempt = state.pending as GuestMergeAttempt | null;
  // The first IndexedDB draft was not published. An empty pending receipt can
  // be upgraded, but do not guess contributions for an old in-flight receipt.
  const visible = state.pendingVisible ?? (attempt === null ? [] : undefined);
  const quantities = new Map(restoreCartItems(state.original).map((item) => [item.lineId, item.qty]));
  if (!Array.isArray(visible) || visible.length !== (attempt?.lines.length ?? 0) ||
      visible.some((entry, index) => {
        const line = attempt?.lines[index];
        return !entry || !line || entry.lineId !== line.lineId ||
          !Number.isInteger(entry.qty) || entry.qty < 0 ||
          entry.qty > line.qty || entry.qty > (quantities.get(line.lineId) ?? 0);
      })) {
    throw new Error("Saved guest merge contributions cannot be recovered safely.");
  }
  // Detect an old release writing after the one-time import. Fail closed,
  // instead of discarding that edit or merging the same purchase intent twice.
  if (localStorage.getItem(CART_STORAGE_KEY) !== state.legacyCart ||
      localStorage.getItem(GUEST_MERGE_STORAGE_KEY) !== state.legacyMerge) {
    throw new Error("An older tab changed the legacy guest cart; close older tabs and recover the cart.");
  }
  return { ...state, pendingVisible: visible } as GuestState;
}

function openGuestDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onerror = () => reject(request.error ?? new Error("Guest cart storage unavailable."));
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Guest cart database is blocked by another tab."));
    };
    request.onsuccess = () => {
      if (blocked) {
        request.result.close();
        return;
      }
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// The callback is synchronous inside the transaction's get event. Resolve only
// on transaction completion, not on put success. If a write aborts, the old
// cart and merge receipt both survive. No network call belongs in this scope.
function transact<T>(
  db: IDBDatabase,
  edit: (state: GuestState) => Edit<T>,
  initialize = false,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite", { durability: "strict" });
    const store = transaction.objectStore(STORE);
    let result: T;
    let failure: unknown;
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () =>
      reject(failure ?? transaction.error ?? new Error("Guest cart transaction aborted."));
    const request = store.get(STATE_KEY);
    request.onsuccess = () => {
      try {
        let value: unknown = request.result;
        if (value === undefined && initialize) {
          value = importLegacy();
          store.put(value, STATE_KEY);
        }
        const update = edit(validateState(value));
        result = update.value;
        if (update.next) store.put(update.next, STATE_KEY);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
  });
}

async function editGuestState<T>(edit: (state: GuestState) => Edit<T>): Promise<T> {
  const db = await openGuestDatabase();
  try {
    // Commit the migration first, then persist the anti-replay marker before
    // any user mutation. If marker storage fails no mutation has taken place.
    await transact(db, () => ({ value: undefined }), true);
    if (localStorage.getItem(MIGRATED_KEY) !== "1") localStorage.setItem(MIGRATED_KEY, "1");
    return await transact(db, edit);
  } finally {
    db.close();
  }
}

function notifyGuestCart() {
  // Hints only: recipients always read the committed IndexedDB state.
  try { localStorage.setItem(SIGNAL_KEY, crypto.randomUUID()); } catch { /* optional signal */ }
  try {
    const channel = new BroadcastChannel(CHANNEL);
    try { channel.postMessage("changed"); } finally { channel.close(); }
  } catch { /* focus/storage also refresh */ }
}

export function subscribeGuestCart(refresh: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIGNAL_KEY || event.key === CART_STORAGE_KEY ||
        event.key === GUEST_MERGE_STORAGE_KEY || event.key === null) refresh();
  };
  const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = refresh;
  } catch { /* storage and focus also refresh */ }
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    channel?.close();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export async function readGuestCart(): Promise<CartItem[]> {
  return editGuestState((state) => ({ value: restoreCartItems(state.original) }));
}

export async function changeGuestCart(change: CartChange): Promise<CartItem[]> {
  const apply = async () => {
    const next = await editGuestState((state) => {
      const changed = change.kind === "add" ? change.item.lineId :
        change.kind === "set" ? change.lineId : undefined;
      const before = restoreCartItems(state.original);
      const items = applyCartChange(before, change).map((item) =>
        changed === item.lineId && navigator.locks && typeof crypto.randomUUID === "function"
          ? { ...item, guestRevision: crypto.randomUUID() }
          : item,
      );
      const beforeQty = new Map(before.map((item) => [item.lineId, item.qty]));
      const afterQty = new Map(items.map((item) => [item.lineId, item.qty]));
      const pendingVisible = state.pendingVisible.map((line) => {
        const remaining = afterQty.get(line.lineId) ?? 0;
        // Reductions consume still-visible submitted units first; additions
        // never resurrect them. A subsequent re-add is entirely new intent.
        const removed = Math.max(0, (beforeQty.get(line.lineId) ?? 0) - remaining);
        return { ...line, qty: Math.max(0, Math.min(remaining, line.qty - removed)) };
      });
      return { value: items, next: { ...state, original: items, pendingVisible } };
    });
    notifyGuestCart();
    return next;
  };
  // IndexedDB serializes even without Web Locks. The lock additionally orders
  // writes relative to a networked merge when the browser supports it.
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
  return navigator.locks.request(CART_STORAGE_KEY, async () => {
    const changed = await editGuestState<boolean>((state) => {
      if (!isCurrent() || state.pending !== null) return { value: false };
      const original = state.original;
      const items = restoreCartItems(original);
      // A malformed or duplicate line must not disappear during normalization.
      if (items.length !== original.length || items.some((item, index) => {
        const raw = original[index] as CartItem;
        return raw.lineId !== item.lineId || raw.qty !== item.qty || raw.variantId !== item.variantId;
      })) return { value: false };
      const remaining = original.filter((_, index) => {
        const item = items[index];
        return !item.guestRevision || !isLiveProductId(item.productId) || !lines.some(
          (line) => line.guest_revision === item.guestRevision &&
            line.product_id === item.productId &&
            line.variant_id === (item.variantId ?? null) &&
            line.quantity === item.qty,
        );
      });
      if (remaining.length === items.length) return { value: false };
      return { value: true, next: { ...state, original: remaining } };
    });
    if (changed) notifyGuestCart();
    return changed;
  });
}

/** Persist the idempotency key before sending; atomically consume and clear it. */
export async function reconcileGuestCart(
  accountId: string,
  send: (attempt: GuestMergeAttempt) => Promise<void>,
  isCurrent: () => boolean,
) {
  if (!navigator.locks) {
    const pending = await editGuestState((state) => ({
      value: state.pending !== null || restoreCartItems(state.original).length > 0,
    }));
    if (!pending) return;
    throw new Error("This browser cannot safely transfer a shared guest cart.");
  }
  await navigator.locks.request(CART_STORAGE_KEY, async () => {
    if (!isCurrent()) return;
    const attempt = await editGuestState<GuestMergeAttempt | null>((state) => {
      if (!isCurrent()) return { value: null };
      if (state.pending) {
        if (state.pending.accountId !== accountId)
          throw new Error("Sign in with the account that started this cart transfer.");
        return { value: state.pending };
      }
      const items = restoreCartItems(state.original);
      if (!items.length) return { value: null };
      const next = makeGuestMergeAttempt(accountId, items, crypto.randomUUID());
      if (!next.lines.length) return { value: null };
      return {
        value: next,
        next: { ...state, pending: next, pendingVisible: visiblePending(state.original, next) },
      };
    });
    if (!attempt || !isCurrent()) return;
    await send(attempt);
    // Even if identity changed during the RPC, this exact acknowledged intent
    // must be consumed; another account cannot claim the pending receipt.
    await editGuestState((state) => {
      if (state.pending?.mergeId !== attempt.mergeId)
        throw new Error("Saved guest merge changed before acknowledgement.");
      const consumed = {
        ...attempt,
        lines: attempt.lines.flatMap((line, index) => {
          const qty = state.pendingVisible[index].qty;
          return qty > 0 ? [{ ...line, qty }] : [];
        }),
      };
      return {
        value: undefined,
        next: {
          ...state,
          original: remainingGuestLines(restoreCartItems(state.original), consumed),
          appliedMergeId: attempt.mergeId,
          pending: null,
          pendingVisible: [],
        },
      };
    });
    notifyGuestCart();
  });
}
