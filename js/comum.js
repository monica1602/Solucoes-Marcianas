import { PARAMETROS, GRADE, ELEVACAO_DM_B64 } from './terreno.js';
import { BASE, PONTOS, TRAJETO } from './ciencia.js';
import { criarTerreno, decodificarElevacao, lonLatParaCelula } from './motor.js';

export { PARAMETROS, GRADE, BASE, PONTOS, TRAJETO };
export const TERRENO = criarTerreno(GRADE, decodificarElevacao(ELEVACAO_DM_B64, GRADE.largura * GRADE.altura), PARAMETROS);
export const CELULA_BASE = lonLatParaCelula(TERRENO, BASE.lon, BASE.lat);
export const PONTOS_CEL = PONTOS.map((p) => ({ ...p, celula: lonLatParaCelula(TERRENO, p.lon, p.lat) }));
export const PONTO_POR_ID = Object.fromEntries(PONTOS_CEL.map((p) => [p.id, p]));

export const fmt = (x, c = 1) => (x === null || x === undefined || Number.isNaN(x) || !Number.isFinite(x) ? '—' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const km = (m) => `${fmt(m / 1000, 2)} km`;
export function hm(s) {
  if (!Number.isFinite(s)) return '—';
  const min = Math.round(s / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

export const ROTAS_INFO = {
  curta: { nome: 'Mais curta', cor: '#60a5fa', desc: 'Minimiza a distância percorrida, respeitando apenas o limite de inclinação.' },
  segura: { nome: 'Menor risco estimado', cor: '#4ade80', desc: 'Minimiza tempo × (1 + α·risco): evita encostas e terreno rugoso.' },
  cientifica: { nome: 'Maior valor científico', cor: '#f2793d', desc: 'Inclui paradas em locais de amostragem dentro do orçamento de tempo.' },
  retorno: { nome: 'Retorno à base', cor: '#e879f9', desc: 'Caminho de menor risco do destino de volta à base.' },
};

export const TEMA_PLOTLY = {
  paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
  font: { color: '#eceff6', family: 'system-ui, sans-serif', size: 12 },
  margin: { l: 55, r: 15, t: 45, b: 50 },
  xaxis: { gridcolor: '#303a52', zerolinecolor: '#303a52' },
  yaxis: { gridcolor: '#303a52', zerolinecolor: '#303a52' },
  legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom' },
};
export const CONFIG_PLOTLY = { responsive: true, displaylogo: false, locale: 'pt-BR' };

const CHAVE = 'marspath-rota';
export function salvarRota(dados) {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); } catch { /* armazenamento indisponível */ }
}
export function lerRota() {
  try { return JSON.parse(localStorage.getItem(CHAVE)); } catch { return null; }
}
