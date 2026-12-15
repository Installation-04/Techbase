import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import axios from 'axios';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { UIProvider } from './components/ui';
import './index.css';
import { install as installOffline } from './lib/offline/manager';

axios.defaults.baseURL = import.meta.env.VITE_API_URL || '';
installOffline(axios);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <UIProvider>
          <App />
        </UIProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// Offline shell: the app's own files are kept by a service worker (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* no HTTPS / blocked: the app simply works online only */ });
  });
}
