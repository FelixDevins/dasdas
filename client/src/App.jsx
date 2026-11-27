import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppShell from './components/AppShell'
import { PageLoader } from './components/ui'
import { useAuth } from './lib/auth'

import Landing from './pages/Landing'
import Login from './pages/Login'
import Register from './pages/Register'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import TwitchImporter from './pages/TwitchImporter'
import ClipGenerator from './pages/ClipGenerator'
import Editor from './pages/Editor'
import AIStudio from './pages/AIStudio'
import Library from './pages/Library'
import Integrations from './pages/Integrations'
import Settings from './pages/Settings'
import Subscription from './pages/Subscription'

function RequireAuth({ children }) {
  const { loading, user } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoader label="Verificando sua sessão…" />
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/entrar" element={<Login />} />
      <Route path="/cadastrar" element={<Register />} />
      <Route path="/recuperar-senha" element={<ForgotPassword />} />
      <Route path="/redefinir-senha" element={<ResetPassword />} />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/painel" element={<Dashboard />} />
        <Route path="/twitch" element={<TwitchImporter />} />
        <Route path="/gerador" element={<ClipGenerator />} />
        <Route path="/editor/:clipId" element={<Editor />} />
        <Route path="/ai-studio" element={<AIStudio />} />
        <Route path="/biblioteca" element={<Library />} />
        <Route path="/integracoes" element={<Integrations />} />
        <Route path="/configuracoes" element={<Settings />} />
        <Route path="/assinatura" element={<Subscription />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
