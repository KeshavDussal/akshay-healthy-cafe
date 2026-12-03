import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import Footer from "./components/Footer";
import Navbar from "./components/Navbar";
import { Container, ToastProvider } from "./components/ui";
import { AuthProvider } from "./contexts/AuthProvider";
import ComponentsPreviewPage from "./pages/ComponentsPreviewPage";
import HomePage from "./pages/HomePage";
import MenuPage from "./pages/MenuPage";

function ProtectedShellPlaceholder({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Container size="md" className="py-16">
      <div className="rounded-2xl border border-forest/15 bg-white p-8 shadow-sm">
        <h1 className="font-display text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-2 text-sm text-ink-muted">{subtitle}</p>
      </div>
    </Container>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/menu" element={<MenuPage />} />
                <Route path="/menu/:slug" element={<MenuPage />} />
                <Route path="/dev/components" element={<ComponentsPreviewPage />} />
                <Route
                  path="/account"
                  element={
                    <ProtectedRoute allowedRoles={["CUSTOMER", "ADMIN"]}>
                      <ProtectedShellPlaceholder
                        title="Customer Account Area"
                        subtitle="Protected by authentication middleware. Profile & order history screens will be added in their feature branch."
                      />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={["ADMIN"]} requiredPermissions={["admin:access"]}>
                      <ProtectedShellPlaceholder
                        title="Owner / Admin Dashboard"
                        subtitle="Protected by ADMIN role and admin:access permission. Dashboard modules will be added in upcoming feature branches."
                      />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
