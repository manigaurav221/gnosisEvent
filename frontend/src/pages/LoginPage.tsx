import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Mail } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { refreshAuth } = useAuth();
  const navigate = useNavigate();

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const res = await api.requestOtp(email);
      setStatusMsg(res.message);
      setStep('otp');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.verifyOtp(email, otp, name);
      await refreshAuth();
      navigate('/team');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-lg border border-zinc-800 bg-dossier p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <div className="font-mono text-xs uppercase tracking-widest text-sky-400">
            Operative Clearance
          </div>
          <h1 className="font-mono text-2xl font-bold text-white">College Email Sign-In</h1>
          <p className="text-sm text-zinc-400">
            Verify your college email address via one-time passcode.
          </p>
        </div>

        {error && (
          <div className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}

        {statusMsg && (
          <div className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            {statusMsg}
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
                College Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@college.edu"
                  className="w-full rounded border border-zinc-700 bg-obsidian pl-9 pr-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded bg-sky-500 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
            >
              {submitting ? 'Sending Code...' : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
                6-Digit OTP Code
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded border border-zinc-700 bg-obsidian pl-9 pr-3 py-2 font-mono text-sm tracking-widest text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400 mb-1.5">
                Display Name (for first-time sign-in)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your Name"
                className="w-full rounded border border-zinc-700 bg-obsidian px-3 py-2 text-sm text-white placeholder-zinc-600 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded bg-sky-500 py-2.5 font-mono text-sm font-semibold text-obsidian hover:bg-sky-400 disabled:opacity-50"
            >
              {submitting ? 'Verifying...' : 'Verify & Enter'}
            </button>

            <button
              type="button"
              onClick={() => setStep('email')}
              className="w-full text-center text-xs text-zinc-400 hover:text-zinc-200"
            >
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
