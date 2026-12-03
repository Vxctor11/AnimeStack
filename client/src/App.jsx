import { Route, Routes } from 'react-router'
import './App.css'
import NavBar from './components/NavBar.jsx'
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards.jsx'
import AnimePage from './pages/AnimePage.jsx'
import ComparePage from './pages/ComparePage.jsx'
import ExplorePage from './pages/ExplorePage.jsx'
import FriendsPage from './pages/FriendsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MyListPage from './pages/MyListPage.jsx'
import NewsPage from './pages/NewsPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import SharedListPage from './pages/SharedListPage.jsx'

export default function App() {
  return (
    <>
      <NavBar />
      <main className="container">
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/registro" element={<RegisterPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<ExplorePage />} />
            <Route path="/buscar" element={<SearchPage />} />
            <Route path="/anime/:malId" element={<AnimePage />} />
            <Route path="/mi-lista" element={<MyListPage />} />
            <Route path="/noticias" element={<NewsPage />} />
            <Route path="/amigos" element={<FriendsPage />} />
            <Route path="/amigos/:username/comparar" element={<ComparePage />} />
            <Route path="/u/:username" element={<ProfilePage />} />
          </Route>
          {/* Lista compartida: se ve con o sin sesión */}
          <Route path="/compartida/:token" element={<SharedListPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </>
  )
}
