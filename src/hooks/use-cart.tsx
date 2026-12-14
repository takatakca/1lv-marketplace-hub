import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Product } from "@/lib/data";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import {
  applyCartChange,
  CART_LIMIT,
  cartLineId,
  cartQuantity,
  isLiveProductId,
  normalizeCartVariant,
  type CartChange,
  type CartItem,
} from "@/lib/cart-model";
import {
  changeGuestCart,
  readGuestCart,
  reconcileGuestCart,
  reconcilePaidGuestCart,
  subscribeGuestCart,
} from "@/lib/guest-cart-storage";
import { getGuestPaymentContext } from "@/services/guest-payment";
import {
  clearAccountCart,
  listAccountCartItems,
  listPaidGuestCartLines,
  transferGuestCart,
  setAccountCartItem,
} from "@/services/account-cart";

export type { CartItem } from "@/lib/cart-model";
type SyncStatus = "syncing" | "ready" | "error";

type CartContextValue = {
  items: CartItem[];
  add: (
    p: Product,
    qty?: number,
    variant?: Record<string, string>,
    variantIdentity?: {
      id: string;
      sku?: string;
      price?: number;
      image?: string;
    },
  ) => void;
  remove: (lineId: string) => void;
  setQty: (lineId: string, qty: number) => void;
  clear: () => void;
  count: number;
  subtotal: number;
  syncStatus: SyncStatus;
  retrySync: () => void;
  refreshPaidCart: (orderId: string, orderNumber: string) => Promise<void>;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

type AccountWrite = { kind: "clear" } | { kind: "set"; target: CartItem; qty: number };
type PendingChange = { change: CartChange; planned?: AccountWrite };

function planWrite(items: CartItem[], change: CartChange): AccountWrite | undefined {
  if (change.kind === "clear") return { kind: "clear" };
  const next = applyCartChange(items, change);
  const lineId = change.kind === "add" ? change.item.lineId : change.lineId;
  const updated = next.find((item) => item.lineId === lineId);
  const target = change.kind === "add" ? updated : items.find((item) => item.lineId === lineId);
  if (!target || !isLiveProductId(target.productId)) return undefined;
  return { kind: "set", target, qty: updated?.qty ?? 0 };
}

function applyWrite(items: CartItem[], write: AccountWrite): CartItem[] {
  if (write.kind === "clear") return [];
  const lineId = write.target.lineId;
  if (write.qty === 0) return items.filter((item) => item.lineId !== lineId);
  const existing = items.find((item) => item.lineId === lineId);
  const line = {
    ...(existing ?? write.target),
    qty: write.qty,
    cartRevision: undefined,
    guestRevision: undefined,
  };
  return existing
    ? items.map((item) => item.lineId === lineId ? line : item)
    : [...items, line].slice(0, CART_LIMIT);
}

function replayCartChanges(items: CartItem[], changes: PendingChange[]): CartItem[] {
  return changes.reduce((current, entry) =>
    entry.planned ? applyWrite(current, entry.planned) : applyCartChange(current, entry.change),
  items);
}

/**
 * Guest intent remains in browser storage; TAKATAK-authorized accounts use
 * the existing protected 1LV RPCs. We never copy another account's cart to
 * guest storage or let a client-supplied price reach financial checkout logic.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [cartView, setCartView] = useState<{ owner: string | null; items: CartItem[] }>({
    owner: null, items: [],
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("syncing");
  const [retryToken, setRetryToken] = useState(0);

  const itemsRef = useRef<CartItem[]>([]);
  const serverItemsRef = useRef<CartItem[]>([]);
  const pendingRef = useRef<PendingChange[]>([]);
  const accountRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const readyRef = useRef(false);
  const flushingRef = useRef(new Map<string, Promise<void>>());
  const guestReadRef = useRef(0);
  const guestWritesRef = useRef(0);
  const guestWriteFailedRef = useRef(false);

  const show = useCallback((next: CartItem[]) => {
    itemsRef.current = next;
    setCartView({ owner: accountRef.current, items: next });
  }, []);

  const refreshGuest = useCallback(async (generation: number) => {
    const request = ++guestReadRef.current;
    const current = () => generation === generationRef.current &&
      request === guestReadRef.current && guestWritesRef.current === 0 &&
      !guestWriteFailedRef.current;
    try {
      const saved = await readGuestCart();
      if (!current()) return;
      show(saved);
      readyRef.current = true;
      setSyncStatus("ready");
    } catch {
      if (!current()) return;
      readyRef.current = false;
      setSyncStatus("error");
    }
  }, [show]);

  const flushPending = useCallback(async () => {
    const account = accountRef.current;
    if (!account || !readyRef.current || flushingRef.current.has(account)) return;
    const generation = generationRef.current;
    const current = () => generation === generationRef.current && account === accountRef.current;
    const queue = pendingRef.current;
    let release = () => {};
    const done = new Promise<void>((resolve) => { release = resolve; });
    flushingRef.current.set(account, done);

    try {
      while (queue.length > 0) {
        if (!current()) return;
        const entry = queue[0];
        // Freeze the absolute write before the first request. A lost response
        // may have committed; re-reading canonical state must not add again.
        const write = entry.planned ?? planWrite(serverItemsRef.current, entry.change);
        if (!write) {
          serverItemsRef.current = applyCartChange(serverItemsRef.current, entry.change);
          queue.shift();
          continue;
        }
        entry.planned = write;
        if (write.kind === "clear") {
          await clearAccountCart(account);
          if (!current()) return;
          serverItemsRef.current = [];
        } else {
          const qty = await setAccountCartItem(account, write.target, write.qty);
          if (!current()) return;
          serverItemsRef.current = applyWrite(serverItemsRef.current, { ...write, qty });
        }
        queue.shift();
      }

      const canonical = await listAccountCartItems(account);
      if (!current()) return;
      serverItemsRef.current = canonical;
      show(replayCartChanges(canonical, queue));
      setSyncStatus(queue.length ? "syncing" : "ready");
    } catch (error) {
      if (!current()) return;
      console.error("[1LV cart] Account sync failed:", error);
      readyRef.current = false;
      setSyncStatus("error");
    } finally {
      // An old generation releases only its own account's write barrier.
      // The current account may have queued work while another was in flight.
      if (flushingRef.current.get(account) === done) flushingRef.current.delete(account);
      release();
      if (readyRef.current && pendingRef.current.length > 0) void flushPending();
    }
  }, [show]);

  useEffect(() => {
    const generation = ++generationRef.current;
    readyRef.current = false;

    if (authLoading) {
      setSyncStatus("syncing");
      return;
    }

    if (!userId) {
      // Explicitly discard the previous user's account cart from this tab.
      accountRef.current = null;
      serverItemsRef.current = [];
      pendingRef.current = [];
      guestWritesRef.current = 0;
      guestWriteFailedRef.current = false;
      show([]);
      setSyncStatus("syncing");
      const refresh = () => { void refreshGuest(generation); };
      const unsubscribe = subscribeGuestCart(refresh);
      refresh();
      return unsubscribe;
    }

    if (accountRef.current !== userId) {
      accountRef.current = userId;
      pendingRef.current = [];
      serverItemsRef.current = [];
      show([]);
    }
    setSyncStatus("syncing");

    void (async () => {
      try {
        // Same-account retries wait for the older request to settle; another
        // account is independent and cannot inherit its queued changes.
        await flushingRef.current.get(userId);
        if (generation !== generationRef.current) return;
        await reconcileGuestCart(
          userId,
          transferGuestCart,
          () => generation === generationRef.current,
        );
        if (generation !== generationRef.current) return;

        const canonical = await listAccountCartItems(userId);
        if (generation !== generationRef.current) return;
        serverItemsRef.current = canonical;
        show(replayCartChanges(canonical, pendingRef.current));
        readyRef.current = true;
        setSyncStatus(pendingRef.current.length ? "syncing" : "ready");
        void flushPending();
      } catch (error) {
        if (generation !== generationRef.current) return;
        console.error("[1LV cart] Unable to load saved cart:", error);
        // Preserve guest intent for a later merge, never silently discard it.
        show(replayCartChanges(serverItemsRef.current, pendingRef.current));
        setSyncStatus("error");
      }
    })();
  }, [authLoading, userId, retryToken, show, flushPending, refreshGuest]);

  const mutate = useCallback(
    (change: CartChange) => {
      if (authLoading || accountRef.current !== userId) {
        toast.info("Your cart is loading. Please try again in a moment.");
        return;
      }
      if (!userId) {
        if (!readyRef.current || guestWriteFailedRef.current) {
          toast.info("Your cart is unavailable. Please retry cart synchronization.");
          return;
        }
        const generation = generationRef.current;
        guestWritesRef.current += 1;
        guestReadRef.current += 1;
        setSyncStatus("syncing");
        // Display only committed guest intent. A failed write must never look
        // like an item was saved, and checkout waits for all outstanding writes.
        void changeGuestCart(change)
          .catch(() => {
            if (generation === generationRef.current) {
              guestWriteFailedRef.current = true;
              toast.error("Guest cart change was not confirmed. Please retry synchronization.");
            }
          })
          .finally(() => {
            if (generation !== generationRef.current) return;
            guestWritesRef.current -= 1;
            if (guestWritesRef.current !== 0) return;
            if (guestWriteFailedRef.current) {
              readyRef.current = false;
              setSyncStatus("error");
            } else {
              void refreshGuest(generation);
            }
          });
        return;
      }

      const next = applyCartChange(itemsRef.current, change);
      show(next);
      pendingRef.current.push({ change });
      if (readyRef.current) {
        setSyncStatus("syncing");
        void flushPending();
      }
    },
    [authLoading, userId, show, flushPending, refreshGuest],
  );

  const add: CartContextValue["add"] = (product, qty = 1, variantInput, variantIdentity) => {
    const variant = normalizeCartVariant(variantInput);
    const variantId = variantIdentity?.id?.trim() || undefined;
    const lineId = cartLineId(product.id, variant, variantId);
    mutate({
      kind: "add",
      item: {
        lineId,
        productId: product.id,
        slug: product.slug,
        title: product.title,
        price:
          typeof variantIdentity?.price === "number" && Number.isFinite(variantIdentity.price)
            ? variantIdentity.price
            : product.price,
        image: variantIdentity?.image || product.images[0] || "",
        vendorSlug: product.vendorSlug,
        qty: cartQuantity(qty),
        ...(variantId ? { variantId } : {}),
        ...(variantIdentity?.sku ? { variantSku: variantIdentity.sku } : {}),
        ...(variant ? { variant } : {}),
      },
    });
  };

  const remove = (lineId: string) => mutate({ kind: "remove", lineId });
  const setQty = (lineId: string, qty: number) => mutate({ kind: "set", lineId, qty });
  const clear = () => mutate({ kind: "clear" });

  const retrySync = useCallback(() => setRetryToken((n) => n + 1), []);

  const refreshPaidCart = useCallback(
    async (orderId: string, orderNumber: string) => {
      if (authLoading || !readyRef.current || accountRef.current !== userId) return;
      const generation = generationRef.current;
      const isCurrent = () =>
        generation === generationRef.current && accountRef.current === userId && readyRef.current;
      try {
        if (userId) {
          // The webhook owns account reconciliation. Only refresh an idle cart
          // and never overwrite edits that started while the request was pending.
          if (flushingRef.current.has(userId) || pendingRef.current.length) return;
          const before = serverItemsRef.current;
          const canonical = await listAccountCartItems(userId);
          if (
            !isCurrent() ||
            before !== serverItemsRef.current ||
            flushingRef.current.has(userId) ||
            pendingRef.current.length
          )
            return;
          serverItemsRef.current = canonical;
          show(canonical);
          return;
        }
        const context = getGuestPaymentContext(orderNumber);
        if (!context || context.orderId !== orderId) return;
        const lines = await listPaidGuestCartLines(orderId, orderNumber, context.checkoutKey);
        const changed = await reconcilePaidGuestCart(lines, () => {
          const current = getGuestPaymentContext(orderNumber);
          return (
            isCurrent() &&
            current?.orderId === orderId &&
            current.checkoutKey === context.checkoutKey
          );
        });
        if (changed && isCurrent()) await refreshGuest(generation);
      } catch {
        // A missed refresh must not discard any intent or break the receipt.
      }
    },
    [authLoading, userId, show, refreshGuest],
  );
  // Mask the previous account synchronously during the render before effects.
  const viewCurrent = !authLoading && cartView.owner === userId && accountRef.current === userId;
  const items = viewCurrent ? cartView.items : [];
  const viewStatus = viewCurrent ? syncStatus : "syncing";
  const count = items.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        add,
        remove,
        setQty,
        clear,
        count,
        subtotal,
        syncStatus: viewStatus,
        retrySync,
        refreshPaidCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
