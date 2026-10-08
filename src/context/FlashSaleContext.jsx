import { createContext, useContext, useEffect, useState } from "react";
import { loadLS, saveLS } from "../utils/helpers";

const FlashSaleContext = createContext(null);

function defaultEndTime() {
  const d = new Date();
  d.setHours(d.getHours() + 18); // mặc định đợt sale kéo dài 18 giờ kể từ lần đầu khởi tạo
  return d.toISOString();
}

const SEED_FLASH_SALE = {
  active: true,
  endsAt: defaultEndTime(),
  // mỗi item: { bookId, salePrice, stockLimit, soldCount }
  items: [
    { bookId: 15, salePrice: 169000, stockLimit: 40, soldCount: 27 },
    { bookId: 17, salePrice: 219000, stockLimit: 30, soldCount: 11 },
    { bookId: 19, salePrice: 149000, stockLimit: 50, soldCount: 38 },
    { bookId: 2, salePrice: 119000, stockLimit: 35, soldCount: 20 },
  ],
};

export function FlashSaleProvider({ children }) {
  const [flashSale, setFlashSale] = useState(() => loadLS("zenith_flash_sale", SEED_FLASH_SALE));

  useEffect(() => saveLS("zenith_flash_sale", flashSale), [flashSale]);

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
