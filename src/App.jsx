import { useState, Suspense, lazy } from "react";
import { Routes, Route, useLocation } from "react-router-dom";

import { ThemeProvider } from "./context/ThemeContext";
import { LangProvider } from "./context/LangContext";
import { AuthProvider } from "./context/AuthContext";
import { BooksProvider } from "./context/BooksContext";
import { CartProvider } from "./context/CartContext";
import { OrdersProvider } from "./context/OrdersContext";
import { WishlistProvider } from "./context/WishlistContext";
import { ReviewsProvider } from "./context/ReviewsContext";
import { VouchersProvider } from "./context/VouchersContext";
import { FlashSaleProvider } from "./context/FlashSaleContext";
import { PointsProvider } from "./context/PointsContext";
import { StoriesProvider } from "./context/StoriesContext";
import { MailProvider } from "./context/MailContext";
import { AudioProvider } from "./context/AudioContext";
import { ToastProvider } from "./context/ToastContext";

import Header from "./components/Header";
import Footer from "./components/Footer";
import AIAssistant from "./components/AIAssistant";
import AIChatWidget from "./components/AIChatWidget";
import WelcomeGift from "./components/WelcomeGift";
import CheckinModal from "./components/CheckinModal";
import { AdminRoute, RequireAuth } from "./components/ProtectedRoute";
import { useLang } from "./context/LangContext";

import Home from "./pages/Home";
import Shop from "./pages/Shop";
import Rankings from "./pages/Rankings";
import Stories from "./pages/Stories";
import StoryDetail from "./pages/StoryDetail";
import StoryReader from "./pages/StoryReader";
import AuthorDashboard from "./pages/AuthorDashboard";
import AudioList from "./pages/AudioList";
import AudioDetail from "./pages/AudioDetail";
import BookDetail from "./pages/BookDetail";
import BookReader from "./pages/BookReader";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import PaymentResult from "./pages/PaymentResult";
import PaymentMock from "./pages/PaymentMock";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Account from "./pages/Account";
import NotFound from "./pages/NotFound";

// Khu vực admin dùng recharts (khá nặng) — tải lười (lazy) để không làm chậm
// trải nghiệm mua sắm của khách hàng thường, vốn không bao giờ vào các trang này.
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const ManageBooks = lazy(() => import("./pages/admin/ManageBooks"));
const ManageOrders = lazy(() => import("./pages/admin/ManageOrders"));
const ManageUsers = lazy(() => import("./pages/admin/ManageUsers"));
const ManageChapters = lazy(() => import("./pages/admin/ManageChapters"));
const ManageVouchers = lazy(() => import("./pages/admin/ManageVouchers"));
const ManageFlashSale = lazy(() => import("./pages/admin/ManageFlashSale"));
const ManageModeration = lazy(() => import("./pages/admin/ManageModeration"));
const ManageAudio = lazy(() => import("./pages/admin/ManageAudio"));

function Shell() {
  const [aiOpen, setAiOpen] = useState(false);
  const location = useLocation();
  const isAdminPage = location.pathname.startsWith("/admin");
  const { t } = useLang();

  return (
    <div className="app-shell">
      <Header onOpenAI={() => setAiOpen(true)} />

      <main className="app-main">
        <Routes>
          <Route path="/" element={<Home onOpenAI={() => setAiOpen(true)} />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/rankings" element={<Rankings />} />
          <Route path="/stories" element={<Stories />} />
          <Route path="/audio" element={<AudioList />} />
          <Route path="/audio/:id" element={<AudioDetail />} />
          <Route path="/stories/:id" element={<StoryDetail />} />
          <Route path="/stories/:id/chapter/:cid" element={<StoryReader />} />
          <Route path="/author" element={<RequireAuth><AuthorDashboard /></RequireAuth>} />
          <Route path="/book/:id" element={<BookDetail />} />
          <Route path="/book/:id/read" element={<BookReader />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/payment/result" element={<PaymentResult />} />
          <Route path="/payment/mock" element={<PaymentMock />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/account"
            element={
              <RequireAuth>
                <Account />
              </RequireAuth>
            }
          />

          <Route
            path="/admin"
            element={
              <AdminRoute>
                <Suspense fallback={<div className="container admin-loading">{t("loading")}</div>}>
                  <AdminLayout />
                </Suspense>
              </AdminRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="books" element={<ManageBooks />} />
            <Route path="books/:id/chapters" element={<ManageChapters />} />
            <Route path="orders" element={<ManageOrders />} />
            <Route path="users" element={<ManageUsers />} />
            <Route path="vouchers" element={<ManageVouchers />} />
            <Route path="flash-sale" element={<ManageFlashSale />} />
            <Route path="moderation" element={<ManageModeration />} />
            <Route path="audio" element={<ManageAudio />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      {!isAdminPage && <Footer />}

      <AIAssistant open={aiOpen} onClose={() => setAiOpen(false)} />
      <AIChatWidget />
      <WelcomeGift />
      <CheckinModal />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LangProvider>
        <ToastProvider>
          <AuthProvider>
            <BooksProvider>
              <WishlistProvider>
                <ReviewsProvider>
                  <FlashSaleProvider>
                    <CartProvider>
                      <OrdersProvider>
                        <VouchersProvider>
                          <PointsProvider>
                            <MailProvider>
                              <AudioProvider>
                                <StoriesProvider>
                                  <Shell />
                                </StoriesProvider>
                              </AudioProvider>
                            </MailProvider>
                          </PointsProvider>
                        </VouchersProvider>
                      </OrdersProvider>
                    </CartProvider>
                  </FlashSaleProvider>
                </ReviewsProvider>
              </WishlistProvider>
            </BooksProvider>
          </AuthProvider>
        </ToastProvider>
      </LangProvider>
    </ThemeProvider>
  );
}
