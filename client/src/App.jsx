import { lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router'
// El orden importa: es el de la cascada.
import './styles/layout.css'
import './styles/catalog.css'
import './styles/news.css'
import './styles/theme.css'
import './styles/friends.css'
import './styles/share.css'
import './styles/profile.css'
import './styles/skeleton.css'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { ErrorMessage, Loader } from './components/Feedback.jsx'
import NavBar from './components/NavBar.jsx'
import { OpenRoute, ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx'
import { useT } from './context/LanguageContext.jsx'

// Cada página se descarga la primera vez que se visita.
const AnimePage = lazy(() => import('./pages/AnimePage.jsx'))
const ComparePage = lazy(() => import('./pages/ComparePage.jsx'))
const ExplorePage = lazy(() => import('./pages/ExplorePage.jsx'))
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'))
const FriendsPage = lazy(() => import('./pages/FriendsPage.jsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'))
const MyListPage = lazy(() => import('./pages/MyListPage.jsx'))
const NewsPage = lazy(() => import('./pages/NewsPage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'))
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.jsx'))
const SearchPage = lazy(() => import('./pages/SearchPage.jsx'))
const SharedListPage = lazy(() => import('./pages/SharedListPage.jsx'))

// Si una página no se puede descargar o dibujar. Recargar también trae los archivos de un deploy nuevo.
function PageError() {
  const t = useT()
  return <ErrorMessage message={t('error.page')} onRetry={() => window.location.reload()} />
}

export default function App() {
  const { pathname } = useLocation()
  return (
    <>
      <NavBar />
      <main className="container">
        <ErrorBoundary resetKey={pathname} fallback={<PageError />}>
          <Suspense fallback={<Loader />}>
            <Routes>
              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/registro" element={<RegisterPage />} />
              </Route>
              {/* Se ven sin cuenta (C-10); con sesión muestran además lo personal */}
              <Route element={<OpenRoute />}>
                <Route path="/" element={<ExplorePage />} />
                <Route path="/buscar" element={<SearchPage />} />
                <Route path="/anime/:malId" element={<AnimePage />} />
                <Route path="/noticias" element={<NewsPage />} />
              </Route>
              <Route element={<ProtectedRoute />}>
                <Route path="/mi-lista" element={<MyListPage />} />
                <Route path="/amigos" element={<FriendsPage />} />
                <Route path="/amigos/:username/comparar" element={<ComparePage />} />
                <Route path="/u/:username" element={<ProfilePage />} />
              </Route>
              {/* Recuperar la contraseña: públicas, también con sesión abierta (el enlace del correo se abre donde sea) */}
              <Route path="/recuperar" element={<ForgotPasswordPage />} />
              <Route path="/restablecer" element={<ResetPasswordPage />} />
              {/* Lista compartida: se ve con o sin sesión */}
              <Route path="/compartida/:token" element={<SharedListPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
    </>
  )
}
