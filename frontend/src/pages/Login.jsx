import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { Button, FormField, Input } from '../components/ui';
import ThemeToggle from '../components/ThemeToggle';
import { authErrorMessage, COPY, PASSWORD_RULE, validateEmail, validatePassword, validateRequired } from '../lib/copy.mjs';
import usePageTitle from '../lib/usePageTitle';

function GoogleLogo() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function MicrosoftLogo() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 23 23" aria-hidden="true" focusable="false">
      <path fill="#f35325" d="M1 1h10v10H1z" />
      <path fill="#81bc06" d="M12 1h10v10H12z" />
      <path fill="#05a6f0" d="M1 12h10v10H1z" />
      <path fill="#ffba08" d="M12 12h10v10H12z" />
    </svg>
  );
}

const SSO_LINK = 'w-full inline-flex items-center justify-center gap-3 min-h-touch px-4 rounded-control bg-white text-gray-900 font-medium border border-line-strong hover:bg-gray-100 transition-colors';

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState({ google: false, microsoft: false });
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const firstField = useRef(null);
  const passwordField = useRef(null);

  const register_ = mode === 'register';
  usePageTitle(register_ ? 'Créer un compte' : 'Connexion');

  useEffect(() => {
    if (searchParams.get('error') === 'sso') {
      setError('La connexion avec ce fournisseur a échoué. Réessayez, ou connectez-vous avec votre courriel et votre mot de passe.');
    }
    if (searchParams.get('error') === 'expired') {
      setError('Votre session a expiré. Reconnectez-vous pour continuer.');
    }
    axios.get('/api/auth/providers').then((res) => setProviders(res.data)).catch(() => {});
  }, [searchParams]);

  const errors = {
    name: register_ ? validateRequired(name, 'Le nom') : '',
    email: validateEmail(email),
    password: register_ ? validatePassword(password) : validateRequired(password, 'Le mot de passe'),
  };
  const shown = (key) => (touched[key] ? errors[key] : '');
  const blur = (key) => () => setTouched((t) => ({ ...t, [key]: true }));

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setTouched({});
    setShowPassword(false);
    requestAnimationFrame(() => firstField.current?.focus());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const order = register_ ? ['name', 'email', 'password'] : ['email', 'password'];
    const firstInvalid = order.find((k) => errors[k]);
    if (firstInvalid) {
      setTouched({ name: true, email: true, password: true });
      requestAnimationFrame(() => document.getElementById(`auth-${firstInvalid}`)?.focus());
      return;
    }
    setLoading(true);
    try {
      if (register_) await register(email.trim(), password, name.trim());
      else await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(authErrorMessage(err, mode));
      setLoading(false);
      // A refused password is retyped: put the cursor back where the fix is.
      if (err.response?.status === 401 || err.response?.status === 409) requestAnimationFrame(() => (err.response.status === 401 ? passwordField : firstField).current?.focus());
    }
  };

  const hasSso = providers.google || providers.microsoft;

  return (
    <div className="min-h-screen bg-canvas text-fg flex items-center justify-center p-4 relative">
      <div className="absolute top-3 right-3"><ThemeToggle /></div>
      <main id="main-content" className="w-full max-w-md">
        <div className="text-center mb-6">
          <p className="text-4xl font-bold text-primary-fg">{COPY.appName}</p>
          <p className="text-fg-muted mt-2">{COPY.tagline}</p>
        </div>

        <div className="bg-surface-raised rounded-card border border-line shadow-overlay p-6 sm:p-8">
          <h1 className="text-title mb-6">{register_ ? COPY.signUp : 'Connexion'}</h1>

          {error && (
            <div role="alert" className="mb-4 p-3 rounded-control border border-danger-border bg-danger-soft text-danger-fg text-sm">
              {error}
            </div>
          )}

          {hasSso && (
            <div className="space-y-3 mb-6">
              {providers.google && (
                <a href="/api/auth/google" className={SSO_LINK}>
                  <GoogleLogo />
                  Continuer avec Google
                </a>
              )}
              {providers.microsoft && (
                <a href="/api/auth/microsoft" className={SSO_LINK}>
                  <MicrosoftLogo />
                  Continuer avec Microsoft 365
                </a>
              )}
              <div className="flex items-center gap-3 text-fg-muted text-sm" role="separator" aria-label="ou">
                <div className="flex-1 h-px bg-line" />
                <span aria-hidden="true">ou</span>
                <div className="flex-1 h-px bg-line" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {register_ && (
              <FormField id="auth-name" label={COPY.fullName} required error={shown('name')}>
                <Input ref={firstField} value={name} onChange={(e) => setName(e.target.value)} onBlur={blur('name')} autoComplete="name" placeholder="Jean Tremblay" autoFocus />
              </FormField>
            )}

            <FormField id="auth-email" label={COPY.email} required error={shown('email')}>
              <Input
                ref={register_ ? undefined : firstField}
                type="email" inputMode="email" autoComplete="username" spellCheck={false} autoCapitalize="none"
                value={email} onChange={(e) => setEmail(e.target.value)} onBlur={blur('email')}
                placeholder="vous@exemple.com" autoFocus={!register_}
              />
            </FormField>

            <FormField id="auth-password" label={COPY.password} required hint={register_ ? PASSWORD_RULE : undefined} error={shown('password')}>
              {(p) => (
                <div className="relative">
                  <Input
                    {...p}
                    ref={passwordField}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={register_ ? 'new-password' : 'current-password'}
                    value={password} onChange={(e) => setPassword(e.target.value)} onBlur={blur('password')}
                    className="pr-24"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-controls="auth-password"
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-touch md:min-h-8 min-w-touch px-3 rounded-control text-sm font-medium text-primary-fg hover:bg-surface-muted"
                  >
                    {showPassword ? 'Masquer' : 'Afficher'}
                    <span className="sr-only"> le mot de passe</span>
                  </button>
                </div>
              )}
            </FormField>

            <Button type="submit" size="lg" fullWidth loading={loading}>
              {loading ? (register_ ? 'Création du compte…' : 'Connexion en cours…') : register_ ? 'Créer mon compte' : COPY.signIn}
            </Button>
          </form>

          {!register_ && (
            <p className="text-sm text-fg-muted mt-4">
              Mot de passe oublié ? Demandez à un administrateur de le réinitialiser.
            </p>
          )}

          <p className="text-center text-sm text-fg-muted mt-6">
            {register_ ? (
              <>Vous avez déjà un compte ?{' '}
                <button type="button" onClick={() => switchMode('login')} className="min-h-touch md:min-h-0 px-1 text-primary-fg font-medium underline hover:no-underline">{COPY.signIn}</button></>
            ) : (
              <>Pas encore de compte ?{' '}
                <button type="button" onClick={() => switchMode('register')} className="min-h-touch md:min-h-0 px-1 text-primary-fg font-medium underline hover:no-underline">{COPY.signUp}</button></>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}
