import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { applyDocumentDirection } from './lib/dir';
import './index.css';

applyDocumentDirection();

async function enableMocking() {
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return;
  if (import.meta.env.DEV) {
    // Break-ui switch: choose the mock dataset before the mocks read it.
    const toggle = await import('./dev/dataToggle');
    toggle.readDataParam();
    toggle.mountDataToggle();
  }
  const { worker } = await import('./mocks/browser');
  await worker.start({ onUnhandledRequest: 'bypass' });
}

// Dev-only token sliders: open any page with ?tune (kept for the tab).
if (import.meta.env.DEV) {
  if (new URLSearchParams(location.search).has('tune')) sessionStorage.setItem('tune', '1');
  if (sessionStorage.getItem('tune'))
    void import('./dev/tokenTuner').then((m) => m.mountTokenTuner());
}

void enableMocking().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
