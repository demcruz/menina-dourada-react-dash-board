import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import RequireAuth from './auth/RequireAuth';
import ChunkErrorBoundary from './components/ChunkErrorBoundary';

// Rotas públicas
import Login from './pages/Login';
import Logout from './pages/Logout';
import AuthCallback from './pages/AuthCallback';

// Rotas protegidas — importadas de forma ESTÁTICA (sem code-splitting por rota).
// Motivo: o carregamento de chunks sob demanda estava sendo abortado pela rede
// de alguns clientes (net::ERR_ABORTED / HTTP 499), quebrando a navegação no
// menu. Empacotando tudo no bundle principal, o app carrega uma única vez e a
// navegação passa a ser 100% client-side, sem novas requisições de rede.
import ProductDashboardPage from './pages/ProductDashboardPage';
import OrdersPage from './pages/OrdersPage';
import CustomersPage from './pages/CustomersPage';
import InventoryPage from './pages/InventoryPage';
import SettingsPage from './pages/SettingsPage';
import CadastroProdutoPage from './pages/CadastroProdutoPage';
import LeadsPage from './pages/leads/LeadsPage';
import LeadDetailPage from './pages/leads/LeadDetailPage';
import CouponsPage from './pages/coupons/CouponsPage';
import BannersPage from './pages/banners/BannersPage';

function App() {
  return (
    <AuthProvider>
      <Router>
        <ChunkErrorBoundary>
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/logout" element={<Logout />} />
            <Route path="/auth/callback" element={<AuthCallback />} />

            {/* Protected routes */}
            <Route
              path="/dashboard"
              element={
                <RequireAuth>
                  <ProductDashboardPage />
                </RequireAuth>
              }
            />

            <Route
              path="/pedidos"
              element={
                <RequireAuth>
                  <OrdersPage />
                </RequireAuth>
              }
            />

            <Route
              path="/clientes"
              element={
                <RequireAuth>
                  <CustomersPage />
                </RequireAuth>
              }
            />

            <Route
              path="/estoque"
              element={
                <RequireAuth>
                  <InventoryPage />
                </RequireAuth>
              }
            />

            <Route
              path="/configuracoes"
              element={
                <RequireAuth>
                  <SettingsPage />
                </RequireAuth>
              }
            />

            <Route
              path="/cadastro"
              element={
                <RequireAuth>
                  <CadastroProdutoPage />
                </RequireAuth>
              }
            />

            <Route
              path="/leads"
              element={
                <RequireAuth>
                  <LeadsPage />
                </RequireAuth>
              }
            />

            <Route
              path="/leads/:email"
              element={
                <RequireAuth>
                  <LeadDetailPage />
                </RequireAuth>
              }
            />

            <Route
              path="/cupons"
              element={
                <RequireAuth>
                  <CouponsPage />
                </RequireAuth>
              }
            />

            <Route
              path="/banners"
              element={
                <RequireAuth>
                  <BannersPage />
                </RequireAuth>
              }
            />

            {/* Redirect root to dashboard */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />

            {/* Catch all - redirect to dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </ChunkErrorBoundary>
      </Router>
    </AuthProvider>
  );
}

export default App;
