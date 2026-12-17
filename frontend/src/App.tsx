import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { TeamPage } from './pages/TeamPage';
import { PuzzlesPage } from './pages/PuzzlesPage';
import { PuzzleDetailPage } from './pages/PuzzleDetailPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-obsidian dossier-grid text-zinc-100 flex flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/puzzles" element={<PuzzlesPage />} />
              <Route path="/puzzles/:slug" element={<PuzzleDetailPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/admin" element={<AdminPage />} />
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
