import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Spinner } from '../components/ui';
import usePageTitle from '../lib/usePageTitle';

export default function AuthCallback() {
  usePageTitle('Connexion');
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (!token) {
      navigate('/login?error=sso');
      return;
    }
    loginWithToken(token)
      .then(() => navigate('/'))
      .catch(() => navigate('/login?error=sso'));
  }, [loginWithToken, navigate]);

  return (
    <main id="main-content" className="min-h-screen flex items-center justify-center bg-canvas text-fg">
      <p role="status" className="flex items-center gap-3 text-section">
        <Spinner size={24} />
        Connexion en cours…
      </p>
    </main>
  );
}
