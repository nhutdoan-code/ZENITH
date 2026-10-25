import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS } from "../utils/helpers";

const FlashSaleContext = createContext(null);

const EMPTY_FLASH_SALE = { active: false, endsAt: new Date().toISOString(), items: [] };

export function FlashSaleProvider({ children }) {
  const [flashSale, setFlashSale] = useState(() => loadLS("zenith_flash_sale", EMPTY_FLASH_SALE));

  useEffect(() => saveLS("zenith_flash_sale", flashSale), [flashSale]);
  useEffect(() => {
    const onSync = (e) => { if (e.detail.keys.includes("zenith_flash_sale")) setFlashSale(loadLS("zenith_flash_sale", EMPTY_FLASH_SALE)); };
    window.addEventListener("zenith-sync", onSync);
    return () => window.removeEventListener("zenith-sync", onSync);
  }, []);

  const setItems = (items) => setFlashSale((prev) => ({ ...prev, items }));
  const setEndsAt = (endsAt) => setFlashSale((prev) => ({ ...prev, endsAt }));
  const setActive = (active) => setFlashSale((prev) => ({ ...prev, active }));

  const addItem = (bookId, salePrice, stockLimit) =>
    setFlashSale((prev) => ({
      ...prev,
      items: [...prev.items.filter((i) => i.bookId !== bookId), { bookId, salePrice, stockLimit, soldCount: 0 }],
    }));

  const removeItem = (bookId) =>
    setFlashSale((prev) => ({ ...prev, items: prev.items.filter((i) => i.bookId !== bookId) }));

  const isLive = flashSale.active && new Date(flashSale.endsAt) > new Date();

  const getSaleInfo = (bookId) => flashSale.items.find((i) => i.bookId === bookId);

  return (
    <FlashSaleContext.Provider
      value={{ flashSale, setItems, setEndsAt, setActive, addItem, removeItem, isLive, getSaleInfo }}
    >
      {children}
    </FlashSaleContext.Provider>
  );
}

export function useFlashSale() {
  return useContext(FlashSaleContext);
}
