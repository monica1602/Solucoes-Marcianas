import { GRADE, PONTOS, TRAJETO } from './comum.js';
import { CLIMA_META } from './clima.js';

const n = (x, c = 0) => Number(x).toLocaleString('pt-BR', { maximumFractionDigits: c });
const amostras = PONTOS.reduce((a, p) => a + p.amostras.length, 0);
document.getElementById('indicadores').innerHTML = [
  [`${n(GRADE.largura * GRADE.altura)}`, `células de ${GRADE.resolucao_m} m no grafo de Jezero`],
  [`${n((GRADE.largura * GRADE.resolucao_m) / 1000, 1)} × ${n((GRADE.altura * GRADE.resolucao_m) / 1000, 1)} km`, 'área coberta (DTM CTX)'],
  [`${PONTOS.length} locais`, `${amostras} amostras do Perseverance`],
  [`${n(TRAJETO.dist_km, 1)} km`, `trajeto real do rover até o sol ${TRAJETO.sol_final}`],
  [`${n(CLIMA_META.n_sols)} sols`, 'de clima REMS (histórico, Gale)'],
].map(([v, l]) => `<div class="indicador"><b>${v}</b><small>${l}</small></div>`).join('');
