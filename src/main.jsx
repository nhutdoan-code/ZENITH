import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import App from "./App.jsx";
import { initStorage } from "./utils/storage";

const root = createRoot(document.getElementById("root"));

// Tải dữ liệu từ máy chủ trước khi hiển thị; nếu máy chủ không phản hồi thì báo lỗi rõ ràng
initStorage()
  .then(() => root.render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>))
  .catch(() =>
    root.render(
      <div className="server-error">
        <h1>Zenith Books</h1>
        <p>Không kết nối được máy chủ. Vui lòng thử lại sau ít phút.</p>
        <p>Cannot reach the server. Please try again shortly.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Thử lại / Retry</button>
      </div>
    )
  );
