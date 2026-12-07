import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import StorefrontBanners from "./components/StorefrontBanners";
import { ToastProvider } from "./components/ui";
import { AuthProvider } from "./contexts/AuthProvider";
import { CartProvider } from "./contexts/CartProvider";
import { WebsiteSettingsProvider } from "./contexts/WebsiteSettingsProvider";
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

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <WebsiteSettingsProvider>
          <CartProvider>
            <BrowserRouter>
              <div className="flex min-h-screen flex-col">
                <Navbar />
                <StorefrontBanners />
                <main className="flex-1">
                  <Routes>
                    <Route path="/" element={<HomePage />} />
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
                    <Route path="/admin/login" element={<AdminLoginPage />} />
                    <Route
                      path="/admin"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access"]}
                          redirectTo="/admin/login"
                        >
                          <AdminDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/expenses"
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
                      path="/admin/reports"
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
                      path="/admin/orders"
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
                      path="/admin/party-orders"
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
                      path="/admin/subscriptions"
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
                      path="/admin/customers"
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
                      path="/admin/inventory"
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
                      path="/admin/coupons"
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
                      path="/admin/loyalty"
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
                    <Route
                      path="/admin/notifications"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access"]}
                          redirectTo="/admin/login"
                        >
                          <AdminNotificationsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/products"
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
                    <Route
                      path="/admin/categories"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access"]}
                          redirectTo="/admin/login"
                        >
                          <AdminCategoriesPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/delivery-settings"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access"]}
                          redirectTo="/admin/login"
                        >
                          <AdminDeliverySettingsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/admin/website-settings"
                      element={
                        <ProtectedRoute
                          allowedRoles={["ADMIN"]}
                          requiredPermissions={["admin:access"]}
                          redirectTo="/admin/login"
                        >
                          <AdminWebsiteSettingsPage />
                        </ProtectedRoute>
                      }
                    />
                  </Routes>
                </main>
                <Footer />
              </div>
            </BrowserRouter>
          </CartProvider>
        </WebsiteSettingsProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
