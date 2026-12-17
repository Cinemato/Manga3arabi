import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { LanguageProvider } from './i18n.jsx';
import { AuthProvider, GuestOnly, RequireAuth } from './auth.jsx';
import Landing from './pages/Landing.jsx';
import AppLayout from './components/app/AppNav.jsx';
import { FullScreenLoader } from './components/app/MangaLoader.jsx';

const Auth = lazy(() => import('./pages/Auth.jsx'));
const NewTranslation = lazy(() => import('./pages/NewTranslation.jsx'));
const Projects = lazy(() => import('./pages/Projects.jsx'));
const Project = lazy(() => import('./pages/Project.jsx'));
const Reader = lazy(() => import('./pages/Reader.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<FullScreenLoader />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<GuestOnly><Auth mode="login" /></GuestOnly>} />
              <Route path="/register" element={<GuestOnly><Auth mode="register" /></GuestOnly>} />
              <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
                <Route path="/translate" element={<NewTranslation />} />
                <Route path="/projects" element={<Projects />} />
                <Route path="/projects/:id" element={<Project />} />
                <Route path="/account" element={<Account />} />
              </Route>
              <Route path="/projects/:id/read" element={<RequireAuth><Reader /></RequireAuth>} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
