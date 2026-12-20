import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Shield, User } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.19-2.08H12z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.23H2.85v2.64C4.53 19.7 8 22 12 22z"
      />
      <path
        fill="#FBBC05"
        d="M6.26 13.72A5.99 5.99 0 0 1 5.94 12c0-.6.11-1.18.32-1.72V7.64H2.85A9.99 9.99 0 0 0 2 12c0 1.61.39 3.13 1.07 4.36l3.19-2.64z"
      />
      <path
        fill="#4285F4"
        d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2 8 2 4.53 4.3 2.85 7.64l3.41 2.64c.81-2.43 3.07-4.23 5.74-4.23z"
      />
    </svg>
  );
}

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { user, refreshAuth } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const switchMode = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === 'signup') {
        if (!normalizedEmail.endsWith('@mnnit.ac.in')) {
          setError('College email must be of the form xyz@mnnit.ac.in');
          setSubmitting(false);
          return;
        }
        await api.register(name.trim(), normalizedEmail, password);
      } else {
        await api.login(normalizedEmail, password);
      }
      await refreshAuth();
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : mode === 'signup'
            ? 'Registration failed.'
            : 'Sign in failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleContinue = async () => {
    setError(null);
    setInfoMsg(null);
    try {
      await api.continueWithGoogle();
    } catch (err) {
      if (err instanceof ApiError && err.status === 501) {
        setInfoMsg(err.message);
      } else {
        setError(err instanceof ApiError ? err.message : 'Google Sign-In is unavailable.');
      }
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-16">
      <div className="rounded-lg border border-zinc-800 bg-dossier p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="space-y-1">
          <div className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Operative Clearance
          </div>
          <h1 className="font-mono text-2xl font-bold text-white">
            {mode === 'login' ? 'Sign In to R.A.V.E.N' : 'Create Operative Account'}
          </h1>
          <p className="text-sm text-zinc-400">
            {mode === 'login'
              ? 'Sign in with your MNNIT college email or admin credentials.'
              : 'Register using your MNNIT college email (xyz@mnnit.ac.in).'}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 rounded border border-zinc-800 bg-obsidian p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
              mode === 'login'
                ? 'bg-zinc-800 text-sky-300 font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`rounded py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
              mode === 'signup'
                ? 'bg-zinc-800 text-sky-300 font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full rounded border border-zinc-700 bg-obsidian pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
              College Email {mode === 'login' ? '/ Admin Email' : ''}
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="xyz@mnnit.ac.in"
                className="w-full rounded border border-zinc-700 bg-obsidian pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="password"
                required
                minLength={mode === 'signup' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter password'}
                className="w-full rounded border border-zinc-700 bg-obsidian pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-sky-500 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing In...'
                : 'Creating Account...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-zinc-800" />
          <span className="mx-3 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
            or
          </span>
          <div className="flex-grow border-t border-zinc-800" />
        </div>

        <button
          type="button"
          onClick={handleGoogleContinue}
          className="flex w-full items-center justify-center gap-2.5 rounded border border-zinc-700 bg-obsidian py-2.5 text-sm font-medium text-zinc-200 hover:border-zinc-500 hover:bg-zinc-900 transition-colors"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </button>

        {mode === 'login' && (
          <div className="flex items-start gap-2 rounded border border-zinc-800/80 bg-obsidian/60 px-3 py-2 text-xs text-zinc-400">
            <Shield className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              Organiser / Admin access uses your assigned admin email and password on this form.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
