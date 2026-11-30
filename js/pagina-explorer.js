import { TERRENO as T, BASE, PONTOS_CEL, CELULA_BASE, TRAJETO, esc, km, hm, fmt } from './comum.js';
import { rotaCientifica, nivelRisco } from './motor.js';
import { MapaMarte, descreverCelula } from './mapa.js';

const $ = (s) => document.getElementById(s);
const CORES = { 'Sedimentar': '#f2793d', 'Ígnea': '#60a5fa', 'Atmosfera': '#e5e7eb', 'Carbonato cimentado por sílica': '#4ade80', 'Serpentinito': '#a3e635', 'Ígnea / impactito': '#c084fc' };
const cor = (tipo) => CORES[tipo] ?? '#fde68a';
const selecionados = new Set(['skinner-ridge', 'wildcat-ridge', 'hidden-harbor', 'rochette']);
let ativo = null, rota = null;

const mapa = new MapaMarte($('mapa'), T, {
  aoClicar: (i) => {
    let melhor = null, dmin = Infinity;
    for (const p of PONTOS_CEL) {
      const d = Math.hypot(Math.floor(p.celula / T.w) - Math.floor(i / T.w), (p.celula % T.w) - (i % T.w));
      if (d < dmin) { dmin = d; melhor = p; }
    }
    if (melhor && dmin < 12 / mapa.zoom + 2) mostrar(melhor.id);
  },
  aoPassar: (i) => { $('mapa-info').textContent = i === null ? 'Clique num ponto para ver detalhes · role para aproximar.' : descreverCelula(T, i); },
});
mapa.definirCamada('nenhuma');
mapa.definir('trajeto', TRAJETO.pontos);

const zonas = [...new Set(PONTOS_CEL.map((p) => p.zona))];
const tipos = [...new Set(PONTOS_CEL.map((p) => p.tipo))];
$('f-zona').innerHTML += zonas.map((z) => `<option>${esc(z)}</option>`).join('');
$('f-tipo').innerHTML += tipos.map((z) => `<option>${esc(z)}</option>`).join('');
$('legenda').innerHTML = tipos.map((t) => `<span><i style="background:${cor(t)};height:10px;width:10px;border-radius:50%"></i>${esc(t)}</span>`).join('') + '<span><i style="background:#fff"></i>trajeto real do Perseverance</span>';
$('f-zona').onchange = $('f-tipo').onchange = desenhar;
const orc = $('orc'); const atOrc = () => { $('orc-v').textContent = `${fmt(+orc.value, 1)} h`; }; orc.oninput = atOrc; atOrc();

function visiveis() {
  return PONTOS_CEL.filter((p) => (!$('f-zona').value || p.zona === $('f-zona').value) && (!$('f-tipo').value || p.tipo === $('f-tipo').value));
}

function desenhar() {
  const vis = visiveis();
  $('lista').innerHTML = vis.map((p) => `<div class="ponto${p.id === ativo ? ' sel' : ''}" data-id="${p.id}">
    <h4><span style="color:${cor(p.tipo)}">●</span> ${esc(p.nome)}</h4>
    <div class="mini">${esc(p.zona)} · ${esc(p.tipo)} · ${p.amostras.length} amostra(s) · valor ${p.valor}</div>
    <label><input type="checkbox" data-sel="${p.id}" ${selecionados.has(p.id) ? 'checked' : ''}> Incluir na caminhada</label>
    <button type="button" class="botao sec pequeno" data-ver="${p.id}">Detalhes</button></div>`).join('');
  $('lista').querySelectorAll('[data-sel]').forEach((c) => c.onchange = () => { c.checked ? selecionados.add(c.dataset.sel) : selecionados.delete(c.dataset.sel); pontos(); });
  $('lista').querySelectorAll('[data-ver]').forEach((b) => b.onclick = () => mostrar(b.dataset.ver));
  pontos(vis);
}

function pontos(vis = visiveis()) {
  const naRota = new Set(rota?.paradas.map((p) => p.id));
  mapa.definir('pontos', vis.map((p) => ({ celula: p.celula, cor: cor(p.tipo), rotulo: p.nome, raio: selecionados.has(p.id) ? 7 : 4, zoomRotulo: naRota.has(p.id) || p.id === ativo ? 1 : 1.6 })));
  mapa.definir('marcadores', [{ celula: CELULA_BASE, texto: 'B', cor: '#e879f9' }]);
}

function mostrar(id) {
  ativo = id;
  const p = PONTOS_CEL.find((q) => q.id === id);
  $('detalhe').innerHTML = `<h3><span style="color:${cor(p.tipo)}">●</span> ${esc(p.nome)}</h3>
    <p class="mini">${esc(p.zona)} · ${p.lat.toFixed(4)}° N, ${p.lon.toFixed(4)}° L · ${descreverCelula(T, p.celula)}</p>
    ${p.nota ? `<p>${esc(p.nota)}</p>` : ''}
    <div class="tabela-rolagem"><table><thead><tr><th>Nº</th><th>Amostra</th><th>Sol</th><th>Tipo</th><th>Local atual (NASA)</th></tr></thead><tbody>
    ${p.amostras.map((a) => `<tr><td>${a.numero}</td><td>${esc(a.nome)}</td><td>${a.sol}</td><td>${esc(a.tipo)}</td><td>${esc(a.local_atual)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="mini">Fonte: <a href="https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/" target="_blank" rel="noopener">NASA – Mars Rock Samples</a>. Posição: waypoint do Perseverance mais próximo do sol de coleta (MMGIS/NASA), precisão de dezenas de metros.</p>`;
  mapa.centralizar(p.celula, Math.max(mapa.zoom, 2.5));
  desenhar();
}

$('montar').onclick = () => {
  const alvos = PONTOS_CEL.filter((p) => selecionados.has(p.id));
  if (!alvos.length) { $('status').textContent = 'Selecione ao menos um local.'; return; }
  $('status').textContent = 'Calculando ordem de visita (Dijkstra + inserção gulosa)…';
  setTimeout(() => {
    rota = rotaCientifica(T, CELULA_BASE, CELULA_BASE, alvos, { orcamento_s: +orc.value * 3600, retorno_s: 0, max_candidatos: alvos.length, max_paradas: alvos.length });
    if (!rota) { $('status').textContent = 'Sem rota possível.'; return; }
    const fora = alvos.filter((a) => !rota.paradas.some((p) => p.id === a.id));
    $('status').textContent = `${rota.paradas.length} de ${alvos.length} locais cabem em ${fmt(+orc.value, 1)} h.`;
    mapa.definir('rotas', [{ caminho: rota.caminho, cor: '#f2793d', largura: 3.5 }]);
    const nv = nivelRisco(rota.risco_medio);
    $('roteiro').innerHTML = `<div class="indicadores"><div class="indicador"><b>${km(rota.distancia_m)}</b><small>distância total (ida e volta)</small></div><div class="indicador"><b>${hm(rota.tempo_total_eva_s)}</b><small>EVA estimada (deslocamento + ${T.p.parada_min} min por parada)</small></div><div class="indicador"><b>${rota.valor}</b><small>valor científico somado</small></div><div class="indicador"><b style="color:${nv.cor}">${nv.nivel}</b><small>risco médio estimado (${fmt(rota.risco_medio, 2)})</small></div></div>
      <ol class="passos"><li><b>Base</b> – saída</li>${rota.paradas.map((p) => `<li><b>${esc(p.nome)}</b> – ${esc(p.tipo)}, ${esc(p.zona)}. Objetivo: ${p.valor >= 5 ? 'examinar rochas formadas ou alteradas por água; potencial de bioassinaturas' : p.valor >= 4 ? 'documentar rocha ígnea para datação e contexto da cratera' : 'caracterizar material superficial'}.</li>`).join('')}<li><b>Base</b> – retorno</li></ol>
      ${fora.length ? `<p class="atencao">Fora do orçamento: ${fora.map((f) => esc(f.nome)).join(', ')}. Aumente o orçamento ou divida em duas caminhadas.</p>` : ''}`;
    pontos();
  }, 30);
};

desenhar();
