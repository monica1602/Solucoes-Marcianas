import { TERRENO as T, BASE, PONTOS_CEL, PONTO_POR_ID, CELULA_BASE, TRAJETO, ROTAS_INFO, fmt, esc, km, hm, TEMA_PLOTLY, CONFIG_PLOTLY, salvarRota } from './comum.js';
import { planejarRotas, nivelRisco, dijkstra, caminhoDijkstra, estatisticas, perfil, celulaParaLonLat } from './motor.js';
import { MapaMarte, CAMADAS, descreverCelula } from './mapa.js';

const $ = (s) => document.getElementById(s);
const PERSONALIZADO = '__clique__';
const estado = { origem: CELULA_BASE, destino: PONTO_POR_ID['wildcat-ridge']?.celula ?? PONTOS_CEL[0].celula, rotas: null, modo: 'planejamento', cliqueDefine: 'destino', emergencia: null };
let arvoreRetorno = null;

const mapa = new MapaMarte($('mapa'), T, {
  aoClicar: (i) => clique(i),
  aoPassar: (i) => { $('mapa-info').textContent = i === null ? 'Passe o mouse sobre o mapa para ver elevação, inclinação e risco · role para aproximar · arraste para mover.' : descreverCelula(T, i); },
});

// Seletores de origem/destino
function opcoes(sel, inicial) {
  sel.innerHTML = `<option value="base">${esc(BASE.nome)}</option>` +
    ['Assoalho da cratera', 'Frente do delta', 'Topo do delta', 'Margem e borda da cratera'].map((z) =>
      `<optgroup label="${z}">${PONTOS_CEL.filter((p) => p.zona === z).map((p) => `<option value="${p.id}">${esc(p.nome)} · ${esc(p.tipo)}</option>`).join('')}</optgroup>`).join('') +
    `<option value="${PERSONALIZADO}">Ponto escolhido no mapa</option>`;
  sel.value = inicial;
}
opcoes($('sel-origem'), 'base');
opcoes($('sel-destino'), 'wildcat-ridge');
const celulaDe = (v) => (v === 'base' ? CELULA_BASE : PONTO_POR_ID[v]?.celula);
$('sel-origem').onchange = (e) => { if (e.target.value !== PERSONALIZADO) { estado.origem = celulaDe(e.target.value); marcadores(); } };
$('sel-destino').onchange = (e) => { if (e.target.value !== PERSONALIZADO) { estado.destino = celulaDe(e.target.value); marcadores(); } };

for (const [id, alvo] of [['clique-origem', 'origem'], ['clique-destino', 'destino']]) {
  $(id).onclick = () => { estado.cliqueDefine = alvo; $('clique-origem').setAttribute('aria-pressed', alvo === 'origem'); $('clique-destino').setAttribute('aria-pressed', alvo === 'destino'); };
}

const sliders = [['orcamento', (v) => `${fmt(+v, 1)} h`], ['max-paradas', (v) => v], ['oxigenio', (v) => `${fmt(+v, 2)} h`], ['progresso', (v) => `${v}%`]];
for (const [id, f] of sliders) { const el = $(id); const out = $(`${id}-v`); const at = () => { out.textContent = f(el.value); }; el.addEventListener('input', at); at(); }

// Camadas
$('camada').innerHTML = Object.entries(CAMADAS).map(([k, v]) => `<option value="${k}">${v.nome}</option>`).join('');
$('camada').value = 'risco';
function aplicarCamada() {
  const nome = $('camada').value;
  let extra = {};
  if (nome === 'retorno') {
    arvoreRetorno ??= dijkstra(T, CELULA_BASE, { reverso: true });
    extra = { tempo: arvoreRetorno.tempo, limite_s: +$('orcamento').value * 3600 / 2 };
  }
  mapa.definirCamada(nome, extra);
  const c = CAMADAS[nome];
  $('legenda').innerHTML = c.legenda ? `<span>${c.nome}:</span><span>${c.min}</span><span class="escala" style="background:${c.legenda}"></span><span>${nome === 'retorno' ? `≥ ${fmt(+$('orcamento').value / 2, 1)} h (metade do orçamento)` : c.max}</span>` : '<span>Ortomosaico CTX 6 m (USGS/NASA), reamostrado.</span>';
}
$('camada').onchange = aplicarCamada;
$('orcamento').addEventListener('change', () => { if ($('camada').value === 'retorno') aplicarCamada(); });
$('opacidade').oninput = (e) => mapa.definirOpacidade(+e.target.value);
$('ver-trajeto').onchange = vetoresFixos;
$('ver-pontos').onchange = vetoresFixos;

function vetoresFixos() {
  mapa.definir('trajeto', $('ver-trajeto').checked ? TRAJETO.pontos : null);
  mapa.definir('pontos', $('ver-pontos').checked
    ? PONTOS_CEL.map((p) => ({ celula: p.celula, rotulo: p.nome, cor: estado.rotas?.cientifica?.paradas.some((q) => q.id === p.id) ? '#f2793d' : '#fde68a', raio: 3 + p.valor * 0.6 }))
    : []);
}

function marcadores() {
  const m = [{ celula: CELULA_BASE, texto: 'B', cor: '#e879f9' }];
  if (estado.modo === 'emergencia') { if (estado.emergencia !== null) m.push({ celula: estado.emergencia, texto: '!', cor: '#f87171' }); }
  else {
    if (estado.origem !== CELULA_BASE) m.push({ celula: estado.origem, texto: 'A', cor: '#93c5fd' });
    m.push({ celula: estado.destino, texto: 'Z', cor: '#fde68a' });
  }
  if (estado.modo === 'exploracao' && estado.rotas) {
    const r = rotaExploracao();
    if (r) m.push({ celula: r.caminho[Math.min(r.caminho.length - 1, Math.round((+$('progresso').value / 100) * (r.caminho.length - 1)))], texto: '●', cor: '#ffffff' });
  }
  mapa.definir('marcadores', m);
}

function clique(i) {
  if (estado.modo === 'emergencia') { emergencia(i); return; }
  if (estado.modo !== 'planejamento') return;
  if (T.bloq[i]) { $('status').textContent = 'Esse ponto tem inclinação acima do limite (25°) e foi bloqueado. Escolha outro.'; return; }
  estado[estado.cliqueDefine] = i;
  $(estado.cliqueDefine === 'origem' ? 'sel-origem' : 'sel-destino').value = PERSONALIZADO;
  $('status').textContent = `${estado.cliqueDefine === 'origem' ? 'Partida' : 'Destino'} definido no mapa. Clique em “Calcular rotas”.`;
  marcadores();
}

function nomeCelula(i) {
  if (i === CELULA_BASE) return 'Base';
  const p = PONTOS_CEL.find((q) => q.celula === i);
  if (p) return p.nome;
  const [lon, lat] = celulaParaLonLat(T, i);
  return `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° L`;
}

function calcular() {
  if (estado.origem === estado.destino) { $('status').textContent = 'Partida e destino são iguais.'; return; }
  $('status').textContent = 'Calculando A*, Dijkstra e inserção de paradas…';
  $('calcular').disabled = true;
  setTimeout(() => {
    const t0 = performance.now();
    const r = planejarRotas(T, estado.origem, estado.destino, PONTOS_CEL, { orcamento_h: +$('orcamento').value, max_paradas: +$('max-paradas').value, base: CELULA_BASE });
    $('calcular').disabled = false;
    if (!r) { estado.rotas = null; $('status').textContent = 'Não há caminho transitável com os limites atuais.'; desenharRotas(); return; }
    estado.rotas = r;
    $('status').textContent = `Rotas calculadas em ${fmt((performance.now() - t0) / 1000, 2)} s no seu navegador.`;
    salvarRota({ origem: nomeCelula(estado.origem), destino: nomeCelula(estado.destino), orcamento_h: r.orcamento_h,
      rotas: Object.fromEntries(['curta', 'segura', 'cientifica', 'retorno'].filter((k) => r[k]).map((k) => [k, { distancia_m: r[k].distancia_m, tempo_s: r[k].tempo_s, tempo_total_eva_s: r[k].tempo_total_eva_s, risco_medio: r[k].risco_medio, risco_max: r[k].risco_max, inclinacao_max: r[k].inclinacao_max, subida_m: r[k].subida_m, paradas: r[k].paradas?.map((p) => p.nome) }])) });
    desenharRotas();
  }, 30);
}
$('calcular').onclick = calcular;

function desenharRotas() {
  const r = estado.rotas;
  vetoresFixos(); marcadores();
  if (!r) { mapa.definir('rotas', []); $('tabela').innerHTML = ''; $('explicacao').innerHTML = ''; $('perfil').innerHTML = ''; $('legenda-rotas').innerHTML = ''; return; }
  const ordem = ['retorno', 'curta', 'segura', 'cientifica'].filter((k) => r[k]);
  mapa.definir('rotas', ordem.map((k) => ({ caminho: r[k].caminho, cor: ROTAS_INFO[k].cor, tracejado: k === 'retorno', largura: k === 'cientifica' ? 3.5 : 3 })));
  $('legenda-rotas').innerHTML = ordem.map((k) => `<span><i style="background:${ROTAS_INFO[k].cor}"></i>${ROTAS_INFO[k].nome}</span>`).join('');
  tabela(r); explicar(r); grafico(r);
  if (estado.modo === 'exploracao') exploracao();
}

function tabela(r) {
  const orc = r.orcamento_h * 3600;
  const linhas = ['curta', 'segura', 'cientifica', 'retorno'].map((k) => {
    const x = r[k];
    if (!x) return `<tr><th scope="row">${ROTAS_INFO[k].nome}</th><td colspan="8">Sem solução no orçamento.</td></tr>`;
    const nv = nivelRisco(x.risco_medio), nm = nivelRisco(x.risco_max);
    const eva = k === 'retorno' ? null : x.tempo_total_eva_s;
    const cabe = eva === null ? '—' : eva <= orc ? '<span class="go">dentro</span>' : '<span class="nogo">excede</span>';
    return `<tr><th scope="row"><span class="chip-rota" style="--c:${ROTAS_INFO[k].cor}">${ROTAS_INFO[k].nome}</span></th>
      <td>${km(x.distancia_m)}</td><td>${hm(x.tempo_s)}</td><td>${fmt(x.subida_m, 0)} m</td><td>${fmt(x.inclinacao_max, 1)}°</td>
      <td><span class="nivel" style="background:${nv.cor}">${nv.nivel}</span> ${fmt(x.risco_medio, 2)}</td>
      <td><span class="nivel" style="background:${nm.cor}">${nm.nivel}</span></td>
      <td>${k === 'cientifica' ? `${x.paradas.length} (valor ${x.valor})` : '—'}</td><td>${eva === null ? '—' : `${hm(eva)} · ${cabe}`}</td></tr>`;
  }).join('');
  $('tabela').innerHTML = `<caption class="sr">Comparação das rotas calculadas</caption><thead><tr><th>Rota</th><th>Distância</th><th>Tempo de deslocamento</th><th>Subida</th><th>Inclinação máx.</th><th>Risco médio</th><th>Risco no pior trecho</th><th>Paradas</th><th>EVA total (ida + paradas + volta) vs ${fmt(r.orcamento_h, 1)} h</th></tr></thead><tbody>${linhas}</tbody>`;
}

function explicar(r) {
  const { curta: c, segura: s, cientifica: ci, retorno: rt } = r;
  const pct = (a, b) => `${fmt(((a - b) / a) * 100, 0)}%`;
  const card = (k, corpo) => `<article class="cartao"><h3 class="chip-rota" style="--c:${ROTAS_INFO[k].cor}">${ROTAS_INFO[k].nome}</h3><p class="mini">${ROTAS_INFO[k].desc}</p>${corpo}</article>`;
  const html = [
    card('curta', `<p><b>Vantagem:</b> é a menor distância (${km(c.distancia_m)}).</p><p><b>Risco:</b> risco médio ${fmt(c.risco_medio, 2)} (${nivelRisco(c.risco_medio).nivel}); passa por inclinação de até ${fmt(c.inclinacao_max, 1)}°.</p>`),
    card('segura', `<p><b>Vantagem:</b> reduz o risco médio em ${pct(c.risco_medio, s.risco_medio).replace('-', '')} em relação à rota curta (${fmt(s.risco_medio, 2)} contra ${fmt(c.risco_medio, 2)}).</p><p><b>Custo:</b> ${s.distancia_m >= c.distancia_m ? `+${km(s.distancia_m - c.distancia_m)} de distância` : 'distância igual ou menor'} e ${hm(Math.abs(s.tempo_s - c.tempo_s))} ${s.tempo_s >= c.tempo_s ? 'a mais' : 'a menos'} de deslocamento.</p>`),
    ci ? card('cientifica', ci.paradas.length
      ? `<p><b>Vantagem:</b> visita ${ci.paradas.length} local(is) de amostragem do Perseverance: ${ci.paradas.map((p) => esc(p.nome)).join(', ')} (valor científico ${ci.valor}).</p><p><b>Custo:</b> ${km(ci.distancia_m)} e EVA total de ${hm(ci.tempo_total_eva_s)}, já incluindo ${hm(ci.tempo_paradas_s)} de paradas e o retorno.</p>`
      : '<p>Nenhuma parada cabe no orçamento atual. Aumente o orçamento ou escolha um destino mais próximo.</p>')
      : card('cientifica', '<p>Sem rota viável dentro do orçamento.</p>'),
  ];
  html.push(card('retorno', `<p><b>Retorno:</b> ${km(rt.distancia_m)} em ${hm(rt.tempo_s)}, risco médio ${fmt(rt.risco_medio, 2)}. Ele é recalculado no sentido inverso porque subir e descer não custam o mesmo.</p>`));
  $('explicacao').innerHTML = html.join('');
  $('explicacao').className = 'grade g2';
}

function grafico(r) {
  if (!window.Plotly) { $('perfil').innerHTML = '<p class="mini">Biblioteca de gráficos indisponível (sem conexão com o CDN).</p>'; return; }
  const dados = ['curta', 'segura', 'cientifica'].filter((k) => r[k]).map((k) => {
    const p = perfil(T, r[k].caminho);
    return { x: p.d.map((d) => d / 1000), y: p.z, name: ROTAS_INFO[k].nome, mode: 'lines', line: { color: ROTAS_INFO[k].cor, width: 2 }, hovertemplate: '%{x:.2f} km · %{y:.0f} m<extra>' + ROTAS_INFO[k].nome + '</extra>' };
  });
  Plotly.react('perfil', dados, { ...TEMA_PLOTLY, height: 300, xaxis: { ...TEMA_PLOTLY.xaxis, title: 'Distância percorrida (km)' }, yaxis: { ...TEMA_PLOTLY.yaxis, title: 'Elevação (m, geoide)' } }, CONFIG_PLOTLY);
}

// Exploração: acompanha a posição simulada ao longo da rota
$('rota-exp').innerHTML = ['segura', 'curta', 'cientifica'].map((k) => `<option value="${k}">${ROTAS_INFO[k].nome}</option>`).join('');
const rotaExploracao = () => estado.rotas?.[$('rota-exp').value];
$('rota-exp').onchange = exploracao;
$('progresso').addEventListener('input', exploracao);
function exploracao() {
  const r = rotaExploracao();
  if (!r) { $('exp-info').textContent = 'Calcule as rotas no modo Planejamento primeiro.'; marcadores(); return; }
  arvoreRetorno ??= dijkstra(T, CELULA_BASE, { reverso: true });
  const k = Math.round((+$('progresso').value / 100) * (r.caminho.length - 1));
  const sub = r.caminho.slice(0, k + 1);
  const feito = estatisticas(T, sub);
  const aqui = r.caminho[k];
  const volta = arvoreRetorno.tempo[aqui];
  const paradas = (r.indices_paradas ?? []).filter((j) => j <= k).length;
  const gasto = feito.tempo_s + paradas * T.p.parada_min * 60;
  const orc = +$('orcamento').value * 3600;
  const folga = orc - gasto - volta;
  const st = folga < 0 ? '<span class="nogo">RETORNAR AGORA</span>' : folga < 1800 ? '<span class="atencao">margem baixa</span>' : '<span class="go">margem adequada</span>';
  $('exp-info').innerHTML = `<p><b>Percorrido:</b> ${km(feito.distancia_m)} · ${hm(gasto)} (inclui ${paradas} parada(s))</p><p><b>Aqui:</b> ${descreverCelula(T, aqui)}</p><p><b>Retorno estimado à base:</b> ${hm(volta)}</p><p><b>Folga no orçamento de ${fmt(orc / 3600, 1)} h:</b> ${hm(Math.abs(folga))} ${folga < 0 ? 'negativa' : ''} · ${st}</p>`;
  marcadores();
}

// Emergência
function emergencia(i) {
  estado.emergencia = i;
  arvoreRetorno ??= dijkstra(T, CELULA_BASE, { reverso: true });
  const cam = caminhoDijkstra(arvoreRetorno, i);
  marcadores();
  if (!cam) { mapa.definir('rotas', []); $('emerg-info').innerHTML = '<p class="nogo">Nenhum caminho transitável até a base a partir deste ponto.</p>'; return; }
  const est = estatisticas(T, cam);
  const o2 = +$('oxigenio').value * 3600;
  const reserva = o2 - est.tempo_s;
  const nv = nivelRisco(est.risco_medio);
  mapa.definir('rotas', [{ caminho: cam, cor: ROTAS_INFO.retorno.cor, largura: 4 }]);
  $('emerg-info').innerHTML = `<h3>Retorno de emergência</h3><p><b>Distância:</b> ${km(est.distancia_m)} · <b>tempo:</b> ${hm(est.tempo_s)}</p><p><b>Risco médio:</b> <span class="nivel" style="background:${nv.cor}">${nv.nivel}</span> · inclinação máx. ${fmt(est.inclinacao_max, 1)}°</p><p><b>Oxigênio simulado após chegar:</b> ${reserva >= 0 ? `${hm(reserva)} de reserva` : `faltariam ${hm(-reserva)}`} → ${reserva < 0 ? '<span class="nogo">insuficiente: acionar resgate</span>' : reserva < 1800 ? '<span class="atencao">reserva crítica (&lt; 30 min)</span>' : '<span class="go">suficiente</span>'}</p><p class="mini">Caminho de Dijkstra pelo menor custo de risco, calculado uma vez para toda a área a partir da base.</p>`;
}
$('oxigenio').addEventListener('input', () => { if (estado.emergencia !== null) emergencia(estado.emergencia); });

// Modos
const AVISOS = {
  planejamento: 'Defina partida e destino (lista ou clique no mapa) e compare as rotas.',
  exploracao: 'Simula o acompanhamento da caminhada: mova o controle para ver o tempo gasto, o retorno estimado e a folga.',
  emergencia: 'Simula uma situação crítica: clique na posição do astronauta para obter o caminho mais seguro até a base.',
};
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
  estado.modo = b.dataset.modo;
  document.querySelectorAll('[data-modo]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  for (const m of ['planejamento', 'exploracao', 'emergencia']) $(`ctl-${m}`).hidden = m !== estado.modo;
  $('modo-aviso').textContent = AVISOS[estado.modo];
  if (estado.modo === 'emergencia') { mapa.definir('rotas', []); $('emerg-info').textContent = 'Clique no mapa.'; estado.emergencia = null; marcadores(); }
  else desenharRotas();
  if (estado.modo === 'exploracao') exploracao();
}));
$('modo-aviso').textContent = AVISOS.planejamento;

aplicarCamada();
vetoresFixos();
marcadores();
const aguardarPlotly = () => (window.Plotly || document.readyState === 'complete' ? calcular() : setTimeout(aguardarPlotly, 100));
aguardarPlotly();
