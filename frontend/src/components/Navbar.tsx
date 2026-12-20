import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Feather, FolderLock, LogIn, LogOut, Shield, Trophy, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, team, eventState, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const statusColors: Record<string, string> = {
    upcoming: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    live: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    concluded: 'border-zinc-500/40 bg-zinc-500/10 text-zinc-300',
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors ${
      isActive
        ? 'bg-zinc-800 text-sky-300 border border-zinc-700'
        : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-obsidian/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded border border-sky-500/30 bg-dossier text-sky-400 group-hover:border-sky-400/60">
              <Feather className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-sm font-bold tracking-widest text-zinc-100">
                PROJECT R.A.V.E.N
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Quiz Club Archive
              </div>
            </div>
          </Link>

          {eventState && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${
                statusColors[eventState.status] ?? statusColors.upcoming
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {eventState.status}
            </span>
          )}
        </div>

        <nav className="flex items-center gap-1 sm:gap-2">
          {user && (
            <>
              <NavLink to="/" end className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/puzzles" className={navLinkClass}>
                <FolderLock className="h-4 w-4" />
                <span className="hidden sm:inline">Case Files</span>
              </NavLink>
              <NavLink to="/leaderboard" className={navLinkClass}>
                <Trophy className="h-4 w-4" />
                <span className="hidden sm:inline">Leaderboard</span>
              </NavLink>
              <NavLink to="/team" className={navLinkClass}>
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">{team ? team.name : 'Team'}</span>
              </NavLink>
              {user.role === 'admin' && (
                <NavLink to="/admin" className={navLinkClass}>
                  <Shield className="h-4 w-4 text-amber-400" />
                  <span className="hidden sm:inline">Admin</span>
                </NavLink>
              )}
            </>
          )}

          {user ? (
            <button
              onClick={handleLogout}
              className="ml-2 flex items-center gap-1.5 rounded border border-zinc-800 bg-dossier px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-700 hover:text-white"
              title={`Signed in as ${user.email}`}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="ml-2 flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-sm font-medium text-sky-300 hover:bg-sky-500/20"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
