// Câu hỏi thường gặp: dùng chung cho tab "Câu hỏi thường gặp" và trợ lý Zeni.
// Nội dung nằm trong translations (faq_<id>_q / faq_<id>_a). kw: từ khoá (không dấu) để Zeni nhận diện câu hỏi.
export const FAQ_GROUPS = ["znit", "author", "community", "system"];

export const FAQ_ITEMS = [
  { id: "znit_what", group: "znit", kw: ["znit la gi", "znit la", "what is znit", "diem thuong la gi", "znit"] },
  { id: "znit_earn", group: "znit", kw: ["nhan znit", "kiem znit", "cach kiem", "co znit", "earn znit", "get znit", "how to earn", "tich diem", "kiem diem"] },
  { id: "znit_use", group: "znit", kw: ["dung znit", "znit de lam gi", "doi znit", "doi qua", "dung diem", "use znit", "spend znit", "redeem", "khung avatar", "huy hieu", "avatar frame", "hang bac", "hang vang"] },
  { id: "checkin", group: "znit", kw: ["diem danh", "check-in", "check in", "checkin", "daily", "hang ngay", "nhan thuong ngay"] },
  { id: "hot", group: "author", kw: ["do hot", "hot la gi", "what is hot", "tinh hot", "luot hot", "hot nghia"] },
  { id: "author_register", group: "author", kw: ["dang ky tac gia", "lam tac gia", "become author", "tro thanh tac gia", "apply author", "author application", "quyen tac gia"] },
  { id: "author_income", group: "author", kw: ["thu nhap", "tinh tien", "tien tac gia", "rut tien", "income", "payout", "earnings", "doanh thu", "chia se doanh thu", "revenue", "tra tien"] },
  { id: "community", group: "community", kw: ["truyen cong dong", "community stories", "truyen co ban", "mua truyen", "ban truyen", "xep hang sach cong dong", "khac gi sach"] },
  { id: "vip", group: "community", kw: ["vip", "chuong vip", "mo khoa chuong", "xem quang cao", "unlock chapter", "xem chuong"] },
  { id: "audio", group: "system", kw: ["sach noi", "audio", "audiobook", "nghe sach", "sach audio", "giong doc", "text to speech"] },
  { id: "data", group: "system", kw: ["luu o dau", "du lieu luu", "database", "co so du lieu", "luu tru", "bao mat", "privacy", "data stored", "where is my data", "du lieu cua toi"] },
];

export const normalizeText = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

export function findFaq(text) {
  const norm = normalizeText(text);
  let best = null;
  let bestScore = 0;
  for (const item of FAQ_ITEMS) {
    let score = 0;
    for (const k of item.kw) if (norm.includes(k)) score += k.length;
    if (score > bestScore) { best = item; bestScore = score; }
  }
  return best;
}
