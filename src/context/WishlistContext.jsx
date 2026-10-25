import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { loadLS, saveLS } from "../utils/helpers";

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  // map dạng { [userId]: [bookId, bookId, ...] }
  const [map, setMap] = useState(() => loadLS("zenith_wishlist", {}));
  const { currentUser } = useAuth();

  useEffect(() => saveLS("zenith_wishlist", map), [map]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_wishlist")) setMap(loadLS("zenith_wishlist", {})); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const userId = currentUser?.id || "guest";
  const wishlist = map[userId] || [];

  const isWishlisted = (bookId) => wishlist.includes(bookId);

  const toggleWishlist = (bookId) => {
    setMap((prev) => {
      const current = prev[userId] || [];
      const next = current.includes(bookId)
        ? current.filter((id) => id !== bookId)
        : [...current, bookId];
      return { ...prev, [userId]: next };
    });
  };

  const removeFromWishlist = (bookId) => {
    setMap((prev) => ({
      ...prev,
      [userId]: (prev[userId] || []).filter((id) => id !== bookId),
    }));
  };

  return (
    <WishlistContext.Provider
      value={{ wishlist, isWishlisted, toggleWishlist, removeFromWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}
