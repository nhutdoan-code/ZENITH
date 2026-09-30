// Bộ gợi ý sách "AI" hoạt động hoàn toàn phía client (không cần gọi API/backend).
// Đây là một bộ so khớp từ khóa + trọng số theo ngữ nghĩa đơn giản, đủ để hiểu các câu hỏi
// dạng tự nhiên bằng tiếng Việt lẫn tiếng Anh về thể loại, tâm trạng, tác giả và ngân sách.
// Ghi chú: nếu muốn nâng cấp lên AI thực sự, có thể thay hàm recommendBooks() bằng một
// lệnh gọi tới Anthropic API (model claude-*) và giữ nguyên phần giao diện AIAssistant.

const CATEGORY_KEYWORDS = {
  Mystery: ["mystery", "trinh thám", "án mạng", "điều tra", "detective", "murder", "vụ án"],
  "Children's Fiction": [
    "children",
    "kids",
    "thiếu nhi",
    "trẻ em",
    "cổ tích",
    "fairy tale",
    "gia đình nhẹ nhàng",
  ],
  "Contemporary Fiction": ["contemporary", "đời thường", "hiện đại", "cuộc sống thường ngày"],
  "Literary Fiction": ["literary", "văn học", "sâu sắc", "nhân văn", "chính kịch", "drama"],
  "Psychological Thriller": [
    "thriller",
    "psychological",
    "tâm lý",
    "hồi hộp",
    "gay cấn",
    "suspense",
    "căng thẳng",
  ],
  Horror: ["horror", "kinh dị", "ma", "quái vật", "rùng rợn", "scary", "sợ hãi", "creepy"],
  Fantasy: [
    "fantasy",
    "phép thuật",
    "giả tưởng",
    "magic",
    "wizard",
    "phù thủy",
    "thần thoại",
    "rồng",
    "epic",
  ],
  Classic: ["classic", "kinh điển", "cổ điển"],
  Philosophy: ["philosophy", "triết học", "chiêm nghiệm", "suy ngẫm"],
  "Science Fiction": [
    "science fiction",
    "sci-fi",
    "khoa học viễn tưởng",
    "tương lai",
    "vũ trụ",
    "robot",
    "công nghệ",
  ],
};

const MOOD_TO_CATEGORY = {
  "nhẹ nhàng": ["Children's Fiction", "Fantasy", "Classic"],
  cozy: ["Children's Fiction", "Fantasy", "Classic"],
  "thư giãn": ["Children's Fiction", "Fantasy", "Classic"],
  buồn: ["Literary Fiction", "Contemporary Fiction"],
  sad: ["Literary Fiction", "Contemporary Fiction"],
  "cảm động": ["Literary Fiction", "Children's Fiction"],
  "hài hước": ["Contemporary Fiction", "Literary Fiction"],
  funny: ["Contemporary Fiction", "Literary Fiction"],
  "kịch tính": ["Psychological Thriller", "Mystery", "Horror"],
  "phiêu lưu": ["Fantasy", "Children's Fiction"],
  adventure: ["Fantasy", "Children's Fiction"],
};

function extractMaxPrice(text) {
  // bắt các dạng: "dưới 300k", "dưới 300.000", "under 300000", "< 250k", "300k trở xuống"
  const t = text.toLowerCase();
  const kMatch = t.match(/(?:dưới|under|less than|<=?|tối đa|max)\s*~?\s*(\d+(?:[.,]\d+)?)\s*k\b/);
  if (kMatch) return parseFloat(kMatch[1].replace(",", ".")) * 1000;

  const plainMatch = t.match(
    /(?:dưới|under|less than|<=?|tối đa|max)\s*~?\s*(\d[\d.,]*)\s*(?:đ|vnd|₫)?/
  );
  if (plainMatch) {
    const raw = plainMatch[1].replace(/[.,]/g, "");
    const n = parseInt(raw, 10);
    if (!isNaN(n) && n > 1000) return n;
    if (!isNaN(n) && n <= 1000) return n * 1000; // "300" nghĩa là 300k theo ngữ cảnh sách
  }

  const kOnly = t.match(/(\d+(?:[.,]\d+)?)\s*k\b/);
  if (kOnly) return parseFloat(kOnly[1].replace(",", ".")) * 1000;

  return null;
}

function extractMinRating(text) {
  const t = text.toLowerCase();
  const m = t.match(/(?:đánh giá|rating)\s*(?:trên|từ|above|over)?\s*(\d(?:[.,]\d)?)/);
  if (m) return parseFloat(m[1].replace(",", "."));
  return null;
}

export function recommendBooks(query, books, limit = 6) {
  const text = query.trim().toLowerCase();
  if (!text) return [];

  const maxPrice = extractMaxPrice(text);
  const minRating = extractMinRating(text);

  // xác định các thể loại được nhắc tới (trực tiếp hoặc qua tâm trạng)
  const matchedCategories = new Set();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => text.includes(k)) || text.includes(cat.toLowerCase())) {
      matchedCategories.add(cat);
    }
  }
  for (const [mood, cats] of Object.entries(MOOD_TO_CATEGORY)) {
    if (text.includes(mood)) cats.forEach((c) => matchedCategories.add(c));
  }

  // tìm tác giả được nhắc trực tiếp ("giống Rick Riordan", "like J.K. Rowling")
  const mentionedAuthor = books.find((b) =>
    text.includes(b.author.toLowerCase().split(" ").slice(-1)[0])
  )?.author;

  const scored = books.map((book) => {
    let score = 0;
    const haystack = `${book.title} ${book.author} ${book.description} ${book.category}`.toLowerCase();

    if (matchedCategories.has(book.category)) score += 4;
    if (mentionedAuthor && book.author === mentionedAuthor) score += 3;

    // trùng từ khóa tự do (mỗi từ có nghĩa trong câu hỏi)
    const words = text
      .replace(/[.,!?;:"']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3);
    words.forEach((w) => {
      if (haystack.includes(w)) score += 0.5;
    });

    if (maxPrice != null) {
      if (book.price <= maxPrice) score += 2;
      else score -= 3;
    }
    if (minRating != null) {
      if (book.rating >= minRating) score += 1.5;
      else score -= 2;
    }

    // ưu tiên nhẹ sách đánh giá cao, còn hàng
    if (book.stock > 0) score += 0.3;
    score += book.rating * 0.2;

    return { book, score };
  });

  const filtered = scored
    .filter((s) => s.score > 0.4)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.book);

  return filtered;
}
