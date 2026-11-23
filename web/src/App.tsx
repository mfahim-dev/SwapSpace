import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { CrashBoundary } from './layout/CrashBoundary'
import { useAuth } from './auth/AuthContext'
import { AuthProvider } from './auth/AuthProvider'
import { SetupNotice } from './components/SetupNotice'
import { AppLayout } from './layout/AppLayout'
import { AuthConfirmedPage } from './pages/AuthConfirmedPage'
import { ExchangePage } from './pages/exchanges/ExchangePage'
import { ExchangesPage } from './pages/exchanges/ExchangesPage'
import { RequestExchangePage } from './pages/exchanges/RequestExchangePage'
import { BrowseNeedsPage, BrowsePage } from './pages/listings/BrowsePage'
import { CreateNeedPage } from './pages/listings/CreateNeedPage'
import { EditNeedPage } from './pages/listings/EditNeedPage'
import { MyNeedsPage } from './pages/listings/MyNeedsPage'
import { NeedDetailPage } from './pages/listings/NeedDetailPage'
import { PersonPage } from './pages/PersonPage'
import { PostChooserPage } from './pages/PostChooserPage'
import { CreateListingPage } from './pages/listings/CreateListingPage'
import { EditListingPage } from './pages/listings/EditListingPage'
import { ListingDetailPage } from './pages/listings/ListingDetailPage'
import { MyListingsPage } from './pages/listings/MyListingsPage'
import { AdminAuditPage } from './pages/admin/AdminAuditPage'
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage'
import { AdminSpotsPage } from './pages/admin/AdminSpotsPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AppealsPage } from './pages/moderation/AppealsPage'
import { PhotosPage } from './pages/moderation/PhotosPage'
import { ModerationPage } from './pages/moderation/ModerationPage'
import { ReportCasePage } from './pages/moderation/ReportCasePage'
import { HelpPage } from './pages/HelpPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { DeleteAccountPage } from './pages/DeleteAccountPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProfilePage } from './pages/ProfilePage'
import { SignUpPage } from './pages/SignUpPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { StatusPage } from './pages/StatusPage'
import { SuggestionsPage } from './pages/SuggestionsPage'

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
          <Route path="signup/verify" element={<VerifyEmailPage />} />
          {/* Old name of the page (before codes replaced links). */}
          <Route path="signup/check-email" element={<Navigate to="/signup/verify" replace />} />
          <Route path="auth/confirmed" element={<AuthConfirmedPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="profile/delete" element={<DeleteAccountPage />} />
          <Route path="people/:id" element={<PersonPage />} />
          <Route path="listings" element={<BrowsePage />} />
          <Route path="listings/new" element={<CreateListingPage />} />
          <Route path="listings/:id" element={<ListingDetailPage />} />
          <Route path="listings/:id/edit" element={<EditListingPage />} />
          <Route path="listings/:id/request" element={<RequestExchangePage />} />
          <Route path="exchanges" element={<ExchangesPage />} />
          <Route path="exchanges/:id" element={<ExchangePage />} />
          <Route path="me/listings" element={<MyListingsPage />} />
          <Route path="post" element={<PostChooserPage />} />
          <Route path="needs" element={<BrowseNeedsPage />} />
          <Route path="needs/new" element={<CreateNeedPage />} />
          <Route path="needs/:id" element={<NeedDetailPage />} />
          <Route path="needs/:id/edit" element={<EditNeedPage />} />
          <Route path="me/needs" element={<MyNeedsPage />} />
          <Route path="suggestions" element={<SuggestionsPage />} />
          <Route path="moderation" element={<ModerationPage />} />
          <Route path="moderation/reports/:id" element={<ReportCasePage />} />
          <Route path="moderation/appeals" element={<AppealsPage />} />
          <Route path="moderation/photos" element={<PhotosPage />} />
          <Route path="admin" element={<Navigate to="/admin/users" replace />} />
          <Route path="admin/users" element={<AdminUsersPage />} />
          <Route path="admin/categories" element={<AdminCategoriesPage />} />
          <Route path="admin/spots" element={<AdminSpotsPage />} />
          <Route path="admin/audit" element={<AdminAuditPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <CrashBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </CrashBoundary>
  )
}
