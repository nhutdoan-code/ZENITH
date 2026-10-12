import { Link } from "react-router-dom";
import { useLang } from "../context/LangContext";

// Dòng nhắc ngắn thay cho các đoạn chú thích dài — nội dung đầy đủ nằm ở "Câu hỏi thường gặp"
export default function FaqHint({ textKey, open }) {
  const { t } = useLang();
  return (
    <p className="faq-hint">
      ℹ️ {t(textKey)}{" "}
      <Link to={`/account?tab=faq${open ? `&open=${open}` : ""}`}>{t("tab_faq")} →</Link>
    </p>
  );
}
