/**
 * Dev-only slider panel to tune design tokens by eye on the real pages.
 * Open any page with ?tune (stays on for the tab), move sliders, press "Copier"
 * and paste the values into src/styles/tokens.css. Never shipped: main.tsx loads it only in DEV.
 */

type Slider = {
  label: string;
  get: () => number;
  set: (v: number) => void;
  min: number;
  max: number;
};

const root = document.documentElement;
const hsl = (name: string) =>
  getComputedStyle(root)
    .getPropertyValue(`--${name}`)
    .trim()
    .split(/\s+/)
    .map((p) => parseFloat(p));
const setHsl = (name: string, h: number, s: number, l: number) =>
  root.style.setProperty(`--${name}`, `${h} ${s}% ${l}%`);

/** One slider moves one HSL channel of one or more tokens, keeping the others. */
function channel(
  label: string,
  tokens: string[],
  index: 0 | 1 | 2,
  min: number,
  max: number,
): Slider {
  return {
    label,
    min,
    max,
    get: () => hsl(tokens[0])[index],
    set: (v) =>
      tokens.forEach((t) => {
        const c = hsl(t);
        c[index] = v;
        setHsl(t, c[0], c[1], c[2]);
      }),
  };
}

const SLIDERS: Slider[] = [
  channel('Marque · teinte', ['primary', 'ring'], 0, 0, 360),
  channel('Marque · saturation', ['primary', 'ring'], 1, 0, 80),
  channel('Marque · luminosité', ['primary', 'ring'], 2, 15, 45),
  channel('Papier · teinte', ['background', 'card', 'muted', 'border'], 0, 0, 360),
  channel('Papier · chaleur', ['background', 'card', 'muted'], 1, 0, 50),
  channel('À faire · teinte', ['todo', 'todo-soft'], 0, 0, 60),
  channel('Prêt · teinte', ['ready', 'ready-soft'], 0, 90, 200),
  {
    label: 'Arrondi (px)',
    min: 0,
    max: 16,
    get: () => parseFloat(getComputedStyle(root).getPropertyValue('--radius')) * 16,
    set: (v) => root.style.setProperty('--radius', `${v / 16}rem`),
  },
];

const TUNED = [
  'background',
  'card',
  'muted',
  'border',
  'primary',
  'ring',
  'todo',
  'todo-soft',
  'ready',
  'ready-soft',
  'radius',
];

export function mountTokenTuner() {
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label', 'Réglage des couleurs (développement)');
  panel.style.cssText =
    'position:fixed;inset-block-end:12px;inset-inline-end:12px;z-index:9999;width:260px;padding:12px;' +
    'background:#111;color:#eee;font:12px/1.4 system-ui;border-radius:8px;box-shadow:0 4px 20px #0005';
  panel.innerHTML = '<strong style="display:block;margin-bottom:8px">Tuner · tokens</strong>';

  for (const s of SLIDERS) {
    const row = document.createElement('label');
    row.style.cssText =
      'display:grid;grid-template-columns:1fr 2.5rem;gap:2px 8px;margin-bottom:6px';
    const value = document.createElement('output');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(s.min);
    input.max = String(s.max);
    input.value = String(Math.round(s.get()));
    input.style.gridColumn = '1 / -1';
    value.textContent = input.value;
    input.addEventListener('input', () => {
      s.set(Number(input.value));
      value.textContent = input.value;
    });
    row.append(s.label, value, input);
    panel.append(row);
  }

  const copy = document.createElement('button');
  copy.textContent = 'Copier les valeurs';
  copy.style.cssText =
    'margin-top:4px;width:100%;padding:6px;border-radius:4px;border:0;cursor:pointer';
  copy.addEventListener('click', async () => {
    const css = TUNED.map(
      (t) => `  --${t}: ${getComputedStyle(root).getPropertyValue(`--${t}`).trim()};`,
    ).join('\n');
    await navigator.clipboard.writeText(css);
    copy.textContent = 'Copié : collez dans tokens.css';
  });
  panel.append(copy);
  document.body.append(panel);
}
