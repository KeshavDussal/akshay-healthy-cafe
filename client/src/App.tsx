import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import AdminLayout from "./components/AdminLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import Footer from "./components/Footer";
import MobileBottomNav from "./components/MobileBottomNav";
import Navbar from "./components/Navbar";
import PwaPrompt from "./components/PwaPrompt";
import RouteProgressBar from "./components/RouteProgressBar";
import SeoHead from "./components/SeoHead";
import SplashScreen from "./components/SplashScreen";
import StorefrontBanners from "./components/StorefrontBanners";
import { ToastProvider } from "./components/ui";
import { AuthProvider } from "./contexts/AuthProvider";
import { CartProvider } from "./contexts/CartProvider";
import { FavoritesProvider } from "./contexts/FavoritesProvider";
import { WebsiteSettingsProvider } from "./contexts/WebsiteSettingsProvider";
import AboutPage from "./pages/AboutPage";
import AccountPage from "./pages/AccountPage";
import AddressesPage from "./pages/AddressesPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminCouponsPage from "./pages/admin/AdminCouponsPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminDeliverySettingsPage from "./pages/admin/AdminDeliverySettingsPage";
import AdminExpensesPage from "./pages/admin/AdminExpensesPage";
import AdminInventoryPage from "./pages/admin/AdminInventoryPage";
import AdminLoginPage from "./pages/admin/AdminLoginPage";
import AdminLoyaltyPage from "./pages/admin/AdminLoyaltyPage";
import AdminNotificationsPage from "./pages/admin/AdminNotificationsPage";
import AdminOrdersPage from "./pages/admin/AdminOrdersPage";
import AdminPartyOrdersPage from "./pages/admin/AdminPartyOrdersPage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminSubscriptionsPage from "./pages/admin/AdminSubscriptionsPage";
import AdminWebsiteSettingsPage from "./pages/admin/AdminWebsiteSettingsPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import CartPage from "./pages/CartPage";
import CategoriesPage from "./pages/CategoriesPage";
import CheckoutPage from "./pages/CheckoutPage";
import ComponentsPreviewPage from "./pages/ComponentsPreviewPage";
import ContactPage from "./pages/ContactPage";
import FavoritesPage from "./pages/FavoritesPage";
import HomePage from "./pages/HomePage";
import LoyaltyPage from "./pages/LoyaltyPage";
import MenuPage from "./pages/MenuPage";
import NotificationsPage from "./pages/NotificationsPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import OrdersPage from "./pages/OrdersPage";
import PartyOrdersPage from "./pages/PartyOrdersPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import SubscriptionsPage from "./pages/SubscriptionsPage";

const NO_INDEX_PREFIXES = [
  "/cart",
  "/checkout",
  "/orders",
  "/account",
  "/profile",
  "/addresses",
  "/loyalty",
  "/notifications",
  "/favorites",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/dev",
];

function StorefrontLayout() {
  const { pathname } = useLocation();
  const isNoIndexRoute = NO_INDEX_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  return (
    <div className="flex min-h-screen flex-col pb-16 md:pb-0">
      {isNoIndexRoute && (
        <SeoHead
          noIndex
          title="Akshav Healthy Cafe — Customer Account & Ordering"
          description="Manage your cart, checkout, orders, and account at Akshav Healthy Cafe."
          canonicalPath={pathname}
        />
      )}
      <Navbar />
      <StorefrontBanners />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <WebsiteSettingsProvider>
          <CartProvider>
            <FavoritesProvider>
              <SplashScreen />
              <BrowserRouter>
                <RouteProgressBar />
                <PwaPrompt />
                <Routes>
                  {/* Standalone Admin Login Window (no customer storefront UI) */}
                  <Route path="/admin/login" element={<AdminLoginPage />} />

                  {/* Isolated Admin Portal Shell with Sidebar Navigation */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute
                        allowedRoles={["ADMIN"]}
                        requiredPermissions={["admin:access"]}
                        redirectTo="/admin/login"
                      >
                        <AdminLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<AdminDashboardPage />} />
                    <Route
                      path="expenses"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "reports:view"]}
                          redirectTo="/admin/login"
                        >
                          <AdminExpensesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="reports"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "reports:view"]}
                          redirectTo="/admin/login"
                        >
                          <AdminReportsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="orders"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "orders:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminOrdersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="party-orders"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "orders:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminPartyOrdersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="subscriptions"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "orders:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminSubscriptionsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="customers"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "users:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminCustomersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="inventory"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "inventory:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminInventoryPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="coupons"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "menu:write"]}
                          redirectTo="/admin/login"
                        >
                          <AdminCouponsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="loyalty"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "users:manage"]}
                          redirectTo="/admin/login"
                        >
                          <AdminLoyaltyPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="notifications" element={<AdminNotificationsPage />} />
                    <Route
                      path="products"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access", "menu:write"]}
                          redirectTo="/admin/login"
                        >
                          <AdminProductsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="categories" element={<AdminCategoriesPage />} />
                    <Route path="delivery-settings" element={<AdminDeliverySettingsPage />} />
                    <Route path="website-settings" element={<AdminWebsiteSettingsPage />} />
                    <Route path="*" element={<Navigate to="/admin" replace />} />
                  </Route>

                  {/* Customer Storefront & Account Routes */}
                  <Route element={<StorefrontLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/categories" element={<CategoriesPage />} />
                    <Route path="/menu" element={<MenuPage />} />
                    <Route path="/subscriptions" element={<SubscriptionsPage />} />
                    <Route path="/party-orders" element={<PartyOrdersPage />} />
                    <Route path="/menu/:slug" element={<ProductDetailPage />} />
                    <Route path="/products/:slug" element={<ProductDetailPage />} />
                    <Route path="/cart" element={<CartPage />} />
                    <Route
                      path="/checkout"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <CheckoutPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/orders/:orderNumber/confirmation"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <OrderConfirmationPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/order-confirmation/:orderNumber"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <OrderConfirmationPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/orders"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <OrdersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/account/orders"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <OrdersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/orders/:orderNumber"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <OrderDetailPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route path="/dev/components" element={<ComponentsPreviewPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route
                      path="/account"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <AccountPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <AccountPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/account/addresses"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <AddressesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/addresses"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <AddressesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/account/loyalty"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <LoyaltyPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/loyalty"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <LoyaltyPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/account/notifications"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <NotificationsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/notifications"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <NotificationsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/account/favorites"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <FavoritesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/favorites"
                      element={
                        <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                          <FavoritesPage />
                        </ProtectedRoute>
                      }
                    />
                  </Route>
                </Routes>
              </BrowserRouter>
            </FavoritesProvider>
          </CartProvider>
        </WebsiteSettingsProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
