import React from 'react';
import ReactDOM from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { App } from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register offline-first PWA Service Worker strictly for web/iOS Safari installs (never inside Android Capacitor)
const isProdBuild = Boolean(
  typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD
);

if (
  typeof window !== 'undefined' &&
  !Capacitor.isNativePlatform() &&
  'serviceWorker' in navigator &&
  isProdBuild
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // ignore registration errors on unsupported origins
    });
  });
}
