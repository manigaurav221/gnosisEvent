import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { LoadingSkeleton } from './components/StateViews';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { TeamPage } from './pages/TeamPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { PuzzleDetailPage } from './pages/PuzzleDetailPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { AdminPage } from './pages/AdminPage';

function HomeOrLogin() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <LoadingSkeleton rows={2} />
      </div>
    );
  }
  return user ? <LandingPage /> : <LoginPage />;
}

function RequireAuthRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <LoadingSkeleton rows={2} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-obsidian dossier-grid text-zinc-100 flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomeOrLogin />} />
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/team"
                element={
                  <RequireAuthRoute>
                    <TeamPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/puzzles"
                element={
                  <RequireAuthRoute>
                    <PuzzlesPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/puzzles/:slug"
                element={
                  <RequireAuthRoute>
                    <PuzzleDetailPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/leaderboard"
                element={
                  <RequireAuthRoute>
                    <LeaderboardPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireAuthRoute>
                    <AdminPage />
                  </RequireAuthRoute>
                }
              />
              <Route
                path="*"
                element={
                  <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-3">
                    <div className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                      Error 404
                    </div>
                    <h1 className="font-mono text-2xl font-bold text-white">Case File Not Found</h1>
                    <p className="text-sm text-zinc-400">
                      The requested archive record does not exist or has been redacted.
                    </p>
                  </div>
                }
              />
            </Routes>
          </main>
          <footer className="border-t border-zinc-800/80 py-6 text-center font-mono text-xs text-zinc-500">
            PROJECT R.A.V.E.N · COLLEGE QUIZ CLUB
          </footer>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
