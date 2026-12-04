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
import ProductDetailPage from "./pages/ProductDetailPage";

function ProtectedShellPlaceholder({
  title,
  subtitle,
  actionTo,
  actionLabel,
}: {
  title: string;
  subtitle: string;
  actionTo?: string;
  actionLabel?: string;
}) {
  return (
    <Container size="md" className="py-16">
      <div className="rounded-2xl border border-forest/15 bg-white p-8 shadow-sm">
        <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-muted">{subtitle}</p>
        {actionTo && actionLabel && (
          <div className="mt-5">
            <Link to={actionTo}>
              <Button variant="primary">{actionLabel}</Button>
            </Link>
          </div>
        )}
      </div>
    </Container>
  );
}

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
                        <ProtectedShellPlaceholder
                          title="Owner / Admin Dashboard"
                          subtitle="Protected by ADMIN role and admin:access permission."
                          actionTo="/admin/categories"
                          actionLabel="Manage Product Categories"
                        />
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
