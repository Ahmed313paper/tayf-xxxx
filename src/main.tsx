import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { isIOSOrIPadOS, isStandalonePWA } from './utils/platform';

if (typeof document !== 'undefined') {
  if (isIOSOrIPadOS()) {
    document.documentElement.dataset.ios = 'true';
  } else {
    delete document.documentElement.dataset.ios;
  }

  if (isStandalonePWA()) {
    document.documentElement.dataset.standalone = 'true';
  } else {
    delete document.documentElement.dataset.standalone;
  }
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in restricted environments
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
