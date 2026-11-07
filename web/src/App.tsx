import { BrowserRouter, Route, Routes } from 'react-router'
import { useAuth } from './auth/AuthContext'
import { AuthProvider } from './auth/AuthProvider'
import { SetupNotice } from './components/SetupNotice'
import { AppLayout } from './layout/AppLayout'
import { AuthConfirmedPage } from './pages/AuthConfirmedPage'
import { CheckEmailPage } from './pages/CheckEmailPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProfilePage } from './pages/ProfilePage'
import { SignUpPage } from './pages/SignUpPage'
import { StatusPage } from './pages/StatusPage'

// All pages and their URLs in one place.
export function AppRoutes() {
  const { configured } = useAuth()
  return (
    <>
      {!configured && <SetupNotice />}
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="signup" element={<SignUpPage />} />
          <Route path="signup/check-email" element={<CheckEmailPage />} />
          <Route path="auth/confirmed" element={<AuthConfirmedPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
