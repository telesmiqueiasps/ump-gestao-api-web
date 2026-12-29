import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { AppShell } from './components/AppShell'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { BoardPage } from './pages/BoardPage'
import { NoticesPage } from './pages/NoticesPage'
import { CalendarPage } from './pages/CalendarPage'
import { ProfilePage } from './pages/ProfilePage'
import { LocalUmpsPage } from './pages/LocalUmpsPage'
import { MembersPage } from './pages/MembersPage'
import { FinancesPage } from './pages/FinancesPage'
import { PresidentPage } from './pages/PresidentPage'
import { SecretaryPage } from './pages/SecretaryPage'
import { StatisticsPage } from './pages/StatisticsPage'
import { SignaturePage } from './pages/SignaturePage'
import { ElectionsPage } from './pages/ElectionsPage'
import { CongressesPage } from './pages/CongressesPage'
import { AdminPage } from './pages/AdminPage'
import { UsersPage } from './pages/UsersPage'
import { SitePage } from './pages/SitePage'
import { PublicVotePage } from './pages/public/PublicVotePage'
import { PublicVoterCodesPage } from './pages/public/PublicVoterCodesPage'
import { PublicSurveyPage } from './pages/public/PublicSurveyPage'
import { PublicCommissionPage } from './pages/public/PublicCommissionPage'
import { PublicPastorApprovalPage } from './pages/public/PublicPastorApprovalPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) return <Navigate to="/" replace />
  return <>{children}</>
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />

            {/* Páginas Públicas (rotas limpas + aliases legados) */}
            <Route path="/votacao" element={<PublicVotePage />} />
            <Route path="/pages/votacao.html" element={<PublicVotePage />} />
            <Route path="/codigos-eleicao" element={<PublicVoterCodesPage />} />
            <Route path="/pages/codigos-eleicao.html" element={<PublicVoterCodesPage />} />
            <Route path="/estatistica" element={<PublicSurveyPage />} />
            <Route path="/pages/survey.html" element={<PublicSurveyPage />} />
            <Route path="/comissao" element={<PublicCommissionPage />} />
            <Route path="/pages/comissao-relator.html" element={<PublicCommissionPage />} />
            <Route path="/credencial-pastor" element={<PublicPastorApprovalPage />} />
            <Route path="/pages/credencial-pastor.html" element={<PublicPastorApprovalPage />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="board" element={<BoardPage />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="finances" element={<FinancesPage />} />
              <Route path="members" element={<MembersPage />} />
              <Route path="local-umps" element={<LocalUmpsPage />} />
              <Route path="secretary" element={<SecretaryPage />} />
              <Route path="president" element={<PresidentPage />} />
              <Route path="statistics" element={<StatisticsPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="notices" element={<NoticesPage />} />
              <Route path="eleicoes" element={<ElectionsPage />} />
              <Route path="site" element={<SitePage />} />
              <Route path="congressos" element={<CongressesPage />} />
              <Route path="signature" element={<SignaturePage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="admin" element={<AdminPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
