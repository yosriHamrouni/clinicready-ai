import type { MockDataset } from '../mocks/dataset';

/**
 * Dev-only "Demo / Worst case / …" switch for the mock data (break-ui).
 * Selection lives in ?data= and sessionStorage, so a reload or navigation keeps it.
 * Called from main.tsx before the mocks load, because they read the choice once at start.
 */
const STATES: [MockDataset, string][] = [
  ['demo', 'Demo'],
  ['worst', 'Worst case'],
  ['empty', 'Empty'],
  ['one', 'One'],
  ['many', '1,200 rows'],
];

export function readDataParam() {
  const param = new URLSearchParams(location.search).get('data');
  if (param && STATES.some(([key]) => key === param)) sessionStorage.setItem('mockData', param);
}

export function mountDataToggle() {
  const current = sessionStorage.getItem('mockData') ?? 'demo';
  const bar = document.createElement('div');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Jeu de données de démonstration (développement)');
  bar.style.cssText =
    'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:9998;display:flex;gap:2px;' +
    'padding:3px;background:#e5e5e5;border-radius:999px;font:12px system-ui;box-shadow:0 1px 4px #0002';
  for (const [key, label] of STATES) {
    const button = document.createElement('button');
    button.textContent = label;
    button.setAttribute('aria-pressed', String(key === current));
    button.style.cssText = `border:0;border-radius:999px;padding:4px 10px;cursor:pointer;color:#111;background:${
      key === current ? '#fff' : 'transparent'
    }`;
    button.addEventListener('click', () => {
      sessionStorage.setItem('mockData', key);
      const url = new URL(location.href);
      url.searchParams.set('data', key);
      location.assign(url);
    });
    bar.append(button);
  }
  document.body.append(bar);
}
