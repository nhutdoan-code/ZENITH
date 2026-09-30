import { createContext, useContext, useEffect, useState } from "react";
import seedBooks from "../data/books";
import { loadLS, saveLS, uid } from "../utils/helpers";

const BooksContext = createContext(null);

export function BooksProvider({ children }) {
  const [books, setBooks] = useState(() => loadLS("zenith_books", seedBooks));

  useEffect(() => saveLS("zenith_books", books), [books]);

  const addBook = (book) => {
    const newBook = {
      ...book,
      id: uid("book"),
      price: Number(book.price) || 0,
      oldPrice: Number(book.oldPrice) || 0,
      stock: Number(book.stock) || 0,
      pages: Number(book.pages) || 0,
      rating: Number(book.rating) || 0,
      publishYear: Number(book.publishYear) || new Date().getFullYear(),
    };
    setBooks((prev) => [newBook, ...prev]);
    return newBook;
  };

  const updateBook = (id, patch) => {
    setBooks((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              ...patch,
              price: Number(patch.price ?? b.price) || 0,
              oldPrice: Number(patch.oldPrice ?? b.oldPrice) || 0,
              stock: Number(patch.stock ?? b.stock) || 0,
              pages: Number(patch.pages ?? b.pages) || 0,
              rating: Number(patch.rating ?? b.rating) || 0,
              publishYear: Number(patch.publishYear ?? b.publishYear) || b.publishYear,
            }
          : b
      )
    );
  };

  const deleteBook = (id) => setBooks((prev) => prev.filter((b) => b.id !== id));

  const decreaseStock = (items) => {
    // items: [{id, qty}]
    setBooks((prev) =>
      prev.map((b) => {
        const line = items.find((i) => i.id === b.id);
        if (!line) return b;
        return { ...b, stock: Math.max(0, b.stock - line.qty) };
      })
    );
  };

  const getBook = (id) => books.find((b) => String(b.id) === String(id));

  // ----- Quản lý chương (đọc trực tuyến demo) -----
  const saveChapter = (bookId, chapter) => {
    setBooks((prev) =>
      prev.map((b) => {
        if (b.id !== bookId) return b;
        const chapters = b.chapters || [];
        const exists = chapters.some((c) => c.id === chapter.id);
        const nextChapters = exists
          ? chapters.map((c) => (c.id === chapter.id ? chapter : c))
          : [...chapters, { ...chapter, id: uid("chapter") }];
        return { ...b, chapters: nextChapters };
      })
    );
  };

  const deleteChapter = (bookId, chapterId) => {
    setBooks((prev) =>
      prev.map((b) =>
        b.id === bookId
          ? { ...b, chapters: (b.chapters || []).filter((c) => c.id !== chapterId) }
          : b
      )
    );
  };

  return (
    <BooksContext.Provider
      value={{
        books,
        addBook,
        updateBook,
        deleteBook,
        decreaseStock,
        getBook,
        saveChapter,
        deleteChapter,
      }}
    >
      {children}
    </BooksContext.Provider>
  );
}

export function useBooks() {
  return useContext(BooksContext);
}
