import { useCallback, useEffect, useState } from "react";
import {
  clearHistory,
  readHistory,
  rememberHistory,
  subscribePrivacy,
} from "@/lib/privacy-preferences";

export function useRecentlyViewed() {
  const [ids, setIds] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setIds(readHistory("products"));
    sync();
    return subscribePrivacy(sync);
  }, []);

  // This callback is an effect dependency on the product page. Keep its identity stable.
  const push = useCallback((id: string) => {
    setIds(rememberHistory("products", id));
  }, []);

  const clear = () => {
    setIds([]);
    clearHistory("products");
  };

  return { ids, push, clear };
}
