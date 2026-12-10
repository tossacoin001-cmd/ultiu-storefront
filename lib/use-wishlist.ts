"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  getServerWishlist,
  getWishlist,
  subscribeWishlist,
  toggleWishlist,
} from "@/lib/wishlist";

/**
 * Saved product ids, live across components and tabs. Read straight from
 * the store with useSyncExternalStore (no state copy in an effect), so the
 * hearts and badge never render an empty list first and then flip.
 */
export function useWishlist() {
  const ids = useSyncExternalStore(subscribeWishlist, getWishlist, getServerWishlist);

  const toggle = useCallback((productId: string) => {
    toggleWishlist(productId);
  }, []);

  return { ids, toggle };
}
