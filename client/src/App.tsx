import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import { Button, Container, ToastProvider } from "./components/ui";
import { AuthProvider } from "./contexts/AuthProvider";
import { CartProvider } from "./contexts/CartProvider";
import AccountPage from "./pages/AccountPage";
import AddressesPage from "./pages/AddressesPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminDeliverySettingsPage from "./pages/admin/AdminDeliverySettingsPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import CartPage from "./pages/CartPage";
import CategoriesPage from "./pages/CategoriesPage";
import CheckoutPage from "./pages/CheckoutPage";
import ComponentsPreviewPage from "./pages/ComponentsPreviewPage";
import HomePage from "./pages/HomePage";
import MenuPage from "./pages/MenuPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import OrdersPage from "./pages/OrdersPage";
import ProductDetailPage from "./pages/ProductDetailPage";

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <div className="flex min-h-screen flex-col">
              <Navbar />
              <main className="flex-1">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/menu" element={<MenuPage />} />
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
                    path="/admin"
                    element={
                      <ProtectedRoute
                        allowedRoles={["ADMIN"]}
                        requiredPermissions={["admin:access"]}
                      >
                        <Container size="md" className="py-16">
                          <div className="rounded-2xl border border-forest/15 bg-white p-8 shadow-sm">
                            <h1 className="font-display text-2xl font-semibold text-ink">
                              Owner / Admin Dashboard
                            </h1>
                            <p className="mt-2 text-sm text-ink-muted">
                              Manage Akshav Healthy Cafe categories and kitchen delivery rules.
                            </p>
                            <div className="mt-6 flex flex-wrap gap-3">
                              <Link to="/admin/categories">
                                <Button variant="primary">Manage Product Categories</Button>
                              </Link>
                              <Link to="/admin/delivery-settings">
                                <Button variant="secondary">Delivery &amp; Kitchen Settings</Button>
                              </Link>
                            </div>
                          </div>
                        </Container>
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/categories"
                    element={
                      <ProtectedRoute
                        allowedRoles={["ADMIN"]}
                        requiredPermissions={["admin:access"]}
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
                      >
                        <AdminDeliverySettingsPage />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
