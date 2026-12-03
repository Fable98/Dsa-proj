import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api/client';
import { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthSuccess: (token: string, user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setLoading(true);
    const demoEmail = 'trader@apexlob.dev';
    const demoPassword = 'demo-password-123';
    try {
      const res = await api.login({ email: demoEmail, password: demoPassword });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch {
      try {
        const res = await api.register({
          name: 'Demo Trader',
          email: demoEmail,
          password: demoPassword,
        });
        onAuthSuccess(res.token, res.user);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Demo login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171326]/40 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-3xl border border-[#E7E3F3] bg-white p-7 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-semibold text-[#171326] tracking-tight">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#7A7490] hover:bg-[#F2EFFB] hover:text-[#171326]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={loading}
          className="w-full mb-5 rounded-full bg-gradient-to-r from-[#EAE6FA] to-[#D4CCF4] border border-[#CBC2EE] py-2.5 text-xs font-semibold text-[#221B3A] hover:brightness-95 transition-all"
        >
          Demo Sign-In
        </button>

        <div className="relative flex items-center justify-center mb-5">
          <span className="border-t border-[#EFEBF8] w-full" />
          <span className="bg-white px-3 text-[11px] text-[#958FA8] uppercase tracking-wider">or</span>
          <span className="border-t border-[#EFEBF8] w-full" />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {mode === 'register' && (
            <input
              type="text"
              required
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-2xl border border-[#E2DDF0] bg-[#FAF9FD] px-4 py-2.5 text-sm text-[#171326] focus:border-[#7C6EE6] focus:bg-white focus:outline-none"
            />
          )}
          <input
            type="email"
            required
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-2xl border border-[#E2DDF0] bg-[#FAF9FD] px-4 py-2.5 text-sm text-[#171326] focus:border-[#7C6EE6] focus:bg-white focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-2xl border border-[#E2DDF0] bg-[#FAF9FD] px-4 py-2.5 text-sm text-[#171326] focus:border-[#7C6EE6] focus:bg-white focus:outline-none"
          />

          {error && (
            <div className="rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs text-[#9F1239]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 rounded-full bg-[#221B3A] py-3 text-sm font-semibold text-white hover:bg-[#312852] disabled:opacity-50 transition-colors"
          >
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#7A7490]">
          {mode === 'login' ? "Don't have an account? " : 'Already registered? '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError(null);
            }}
            className="text-[#221B3A] hover:underline font-semibold"
          >
            {mode === 'login' ? 'Create one' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
};
