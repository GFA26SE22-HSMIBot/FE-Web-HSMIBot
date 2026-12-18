import type { Plugin } from 'postcss';

// One Tailwind color can be a surface, a border or text. Only adapt the
// relevant property, leaving solid buttons, white text and SVG paint alone.
const accents = {
  blue: '#75b4ff', sky: '#67ceff', cyan: '#67e8f9', teal: '#5eead4',
  emerald: '#6ee7b7', amber: '#fcd34d', yellow: '#fde047', orange: '#fdba74',
  rose: '#fda4af', red: '#fca5a5', indigo: '#a5b4fc', violet: '#c4b5fd', purple: '#d8b4fe',
};

// Older views use literal Tailwind colors in arbitrary utilities.
const aliases: Record<string, string> = {
  f8fafc: 'slate-50', f5f8fc: 'slate-50', f6f8fc: 'slate-50', f8fdff: 'slate-50',
  f1f5f9: 'slate-100', e8eaed: 'slate-100', e2e8f0: 'slate-200', cbd5e1: 'slate-300',
  '94a3b8': 'slate-400', '64748b': 'slate-500', '475569': 'slate-600', '334155': 'slate-700', '0f172a': 'slate-900',
  f0f9ff: 'sky-50', e0f2fe: 'sky-100', bae6fd: 'sky-200', '7dd3fc': 'sky-300', '0284c7': 'sky-600', '0369a1': 'sky-700',
  ecfdf5: 'emerald-50', d1fae5: 'emerald-100', a7f3d0: 'emerald-200', '6ee7b7': 'emerald-300',
  '86efac': 'emerald-300', '059669': 'emerald-600', '047857': 'emerald-700', '065f46': 'emerald-800',
  fffdf5: 'amber-50', fffbeb: 'amber-50', fef3c7: 'amber-100', fde68a: 'amber-200',
  fcd34d: 'amber-300', d97706: 'amber-600', b45309: 'amber-700', '92400e': 'amber-800',
  fef2f2: 'red-50', fecaca: 'red-200', '991b1b': 'red-800',
  eef2ff: 'indigo-50', c7d2fe: 'indigo-200', '4f46e5': 'indigo-600',
  faf5ff: 'purple-50', f3e8ff: 'purple-100', '7e22ce': 'purple-700',
  fff7ed: 'orange-50', ffedd5: 'orange-100', c2410c: 'orange-700',
  ccfbf1: 'teal-100', '99f6e4': 'teal-200', '0f766e': 'teal-700',
  ecfeff: 'cyan-50', cffafe: 'cyan-100', '0e7490': 'cyan-700',
};

function themeRole(property: string, token: string) {
  const [family, shade] = token.split('-');
  const level = Number(shade);
  const text = property === 'color';
  const surface = property === 'background-color' || property.startsWith('--tw-gradient-');
  if (token === 'white') return surface ? 'surface' : null;
  if (token === 'black') return text ? 'heading' : null;
  if (family === 'slate') {
    if (text) {
      if (level >= 800) return 'heading';
      if (level >= 600) return 'body';
      if (level >= 400) return 'muted';
    } else if (surface) {
      if (level === 50) return 'canvas';
      if (level === 100) return 'raised';
      if (level <= 300) return 'control';
    } else if (level <= 300) {
      return level === 300 ? 'outline' : 'line';
    }
  }
  if (!Object.hasOwn(accents, family)) return null;
  if (text) return level >= 500 ? family : null;
  if (surface) return level <= 200 ? family + (level === 50 ? '-soft' : '-tint') : null;
  return level <= 300 ? family + '-line' : null;
}

export function themeColors(): Plugin {
  return {
    postcssPlugin: 'hsmibot-theme-colors',
    Once(root) {
      let hasUtilities = false;
      // Use fallback values so the original utilities, including hover,
      // disabled, responsive variants and opacity, still own the cascade.
      root.walkAtRules('layer', layer => {
        if (layer.params !== 'utilities') return;
        hasUtilities = true;
        layer.walkDecls(/^(color|background-color|border(-\w+)*-color|outline-color|--tw-ring(-offset)?-color|--tw-gradient-(from|via|to))$/, decl => {
          if (decl.value.includes('var(--color-white)') && / [123]?\d%/.test(decl.value)) return;
          if (decl.parent?.type === 'rule' && decl.parent.selector.includes('::after')) return;
          decl.value = decl.value.replace(/var\(--color-([\w-]+)\)|#([a-f\d]{6})\b/gi, (value, name, hex) => {
            const token = name ?? aliases[hex.toLowerCase()];
            const role = token && themeRole(decl.prop, token);
            return role ? `var(--ui-${role}, ${value})` : value;
          });
        });
      });
      if (!hasUtilities) return;
      const colors: Record<string, string> = {};
      for (const [name, color] of Object.entries(accents)) {
        colors[name] = color;
        for (const [role, weight] of [['soft', 9], ['tint', 16], ['line', 34]]) {
          colors[`${name}-${role}`] = `color-mix(in srgb, ${color} ${weight}%, var(--ui-surface))`;
        }
      }
      root.append({
        selector: ':root[data-theme="dark"]',
        nodes: Object.entries(colors).map(([name, value]) => ({
          prop: '--ui-' + name, value, source: root.source,
        })),
      });
    },
  };
}
