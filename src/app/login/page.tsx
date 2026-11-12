import type { Metadata } from 'next';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = {
  title: 'Connexion · Quartier Général',
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <main className="login">
      <div className="login-card">
        <div className="login-logo" aria-hidden="true">QG</div>
        <h1 className="login-title">Quartier Général</h1>
        <LoginForm />
      </div>
      <style>{`
        body { margin: 0; background: #14161f; }
        .login { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; font-family: var(--font-pixel), monospace; color: #e8eaf6; }
        .login-card { width: 100%; max-width: 340px; background: #1e2130; border: 2px solid #3a3f5c; border-radius: 8px; padding: 24px; box-shadow: 0 4px 0 #0c0d14; display: flex; flex-direction: column; align-items: center; gap: 16px; }
        .login-logo { width: 56px; height: 56px; border-radius: 8px; background: #ff7a45; color: #1e2130; font-weight: 700; font-size: 24px; display: flex; align-items: center; justify-content: center; box-shadow: inset 0 -4px 0 rgba(0,0,0,.25); }
        .login-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: .04em; text-align: center; }
        .login-form { width: 100%; display: flex; flex-direction: column; gap: 12px; }
        .login-form label { display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
        .login-form input { font: inherit; font-size: 14px; padding: 10px; border-radius: 6px; border: 2px solid #3a3f5c; background: #14161f; color: inherit; }
        .login-form input:focus { outline: none; border-color: #ff7a45; }
        .login-form button { font: inherit; font-weight: 700; font-size: 14px; padding: 12px; border-radius: 6px; border: 0; background: #ff7a45; color: #1e2130; cursor: pointer; box-shadow: 0 3px 0 #a84a22; }
        .login-form button:disabled { opacity: .6; cursor: default; }
        .login-error { margin: 0; color: #ff8a8a; font-size: 12px; text-align: center; }
      `}</style>
    </main>
  );
}
