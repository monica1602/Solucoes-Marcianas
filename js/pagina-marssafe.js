import { TERRENO as T, PONTOS_CEL, PONTO_POR_ID, CELULA_BASE, ROTAS_INFO, fmt, esc, km, hm, TEMA_PLOTLY, CONFIG_PLOTLY, lerRota } from './comum.js';
import { CLIMA_META, CLIMA_MENSAL } from './clima.js';
import { planejarRotas, nivelRisco } from './motor.js';

const $ = (s) => document.getElementById(s);
const RAD_MSV_SOL = 0.64;
const SOL_H = 24.66;
$('n-sols').textContent = CLIMA_META.n_sols.toLocaleString('pt-BR');
$('periodo').textContent = `${CLIMA_META.inicio.split('-').reverse().join('/')} a ${CLIMA_META.fim.split('-').reverse().join('/')}`;

// Rotas: a última calculada no MarsPath (se houver) e cenários pré-calculados.
const cenarios = {};
const salva = lerRota();
for (const [id, nome] of [['wildcat-ridge', 'Wildcat Ridge'], ['cheyava-falls', 'Cheyava Falls']]) {
  const p = PONTO_POR_ID[id];
  if (!p) continue;
  const r = planejarRotas(T, CELULA_BASE, p.celula, PONTOS_CEL, { orcamento_h: 8, max_paradas: 3 });
  if (!r) continue;
  for (const k of ['segura', 'cientifica', 'curta']) {
    if (!r[k]) continue;
    cenarios[`${id}:${k}`] = { nome: `Base → ${nome} · ${ROTAS_INFO[k].nome}`, ida: r[k], retorno: r.retorno, paradas: r[k].paradas?.length ?? 0 };
  }
}
if (salva?.rotas?.segura) {
  for (const k of ['segura', 'cientifica', 'curta']) {
    const x = salva.rotas[k];
    if (x) cenarios[`salva:${k}`] = { nome: `Último plano do MarsPath: ${salva.origem} → ${salva.destino} · ${ROTAS_INFO[k].nome}`, ida: x, retorno: salva.rotas.retorno, paradas: x.paradas?.length ?? 0 };
  }
}
$('rota').innerHTML = Object.entries(cenarios).map(([k, c]) => `<option value="${k}">${esc(c.nome)}</option>`).join('');
if (salva?.rotas?.segura) $('rota').value = 'salva:segura';
$('rota-origem').textContent = salva ? 'Inclui o último plano calculado na página MarsPath AI.' : 'Calcule um plano no MarsPath AI para trazê-lo para cá.';

const estacao = (ls) => ['primavera', 'verão', 'outono', 'inverno'][Math.floor(ls / 90)];
$('mes').innerHTML = CLIMA_MENSAL.map((m) => `<option value="${m.mes}">Mês ${m.mes} · Ls ${m.ls_ini}°–${m.ls_ini + 30}° · ${estacao(m.ls_ini)} no hemisfério norte</option>`).join('');
$('mes').value = '3';

for (const [id, f] of [['o2', (v) => `${fmt(+v, 1)} h`], ['bat', (v) => `${fmt(+v, 1)} h`], ['reserva', (v) => `${v}%`]]) {
  const el = $(id); const at = () => { $(`${id}-v`).textContent = f(el.value); }; el.addEventListener('input', () => { at(); avaliar(); }); at();
}
for (const id of ['rota', 'mes', 'poeira']) $(id).onchange = avaliar;

function avaliar() {
  const c = cenarios[$('rota').value];
  if (!c) return;
  const m = CLIMA_MENSAL.find((x) => x.mes === +$('mes').value);
  const poeira = $('poeira').value;
  const frio = m.tmin_media < -60 ? Math.min(0.25, (-60 - m.tmin_media) / 80) : 0;
  const fatorIda = 1 + 0.8 * c.ida.risco_medio + 0.04 * Math.min(c.ida.subida_m / Math.max(c.ida.distancia_m, 1) * 57.3, 20);
  const fatorVolta = 1 + 0.8 * c.retorno.risco_medio + 0.04 * Math.min(c.retorno.subida_m / Math.max(c.retorno.distancia_m, 1) * 57.3, 20);
  const hParadas = c.paradas * T.p.parada_min / 60;
  const hIda = c.ida.tempo_s / 3600, hVolta = c.retorno.tempo_s / 3600;
  const extraE = 1 + frio + (poeira === 'regional' ? 0.1 : 0);
  const o2 = hIda * fatorIda + hParadas * 0.9 + hVolta * fatorVolta;
  const en = (hIda * fatorIda + hParadas * 1.0 + hVolta * fatorVolta) * extraE;
  const capO2 = +$('o2').value, capE = +$('bat').value, res = +$('reserva').value / 100;
  const sobraO2 = 1 - o2 / capO2, sobraE = 1 - en / capE;
  const hTotal = hIda + hParadas + hVolta;
  const dose = RAD_MSV_SOL * hTotal / SOL_H;
  const riscoMax = Math.max(c.ida.risco_max, c.retorno.risco_max);

  const itens = [
    ['Terreno: risco médio estimado da ida', c.ida.risco_medio < 0.35, `${fmt(c.ida.risco_medio, 2)} (${nivelRisco(c.ida.risco_medio).nivel})`, 'Índice de inclinação e rugosidade do DTM CTX 20 m'],
    ['Terreno: pior trecho', riscoMax < 0.6 ? true : null, `${fmt(riscoMax, 2)} (${nivelRisco(riscoMax).nivel}) · incl. máx. ${fmt(Math.max(c.ida.inclinacao_max, c.retorno.inclinacao_max ?? 0), 1)}°`, 'Trecho a inspecionar com HiRISE ou câmera antes da EVA'],
    ['Oxigênio: reserva ao retornar', sobraO2 >= res, `${fmt(sobraO2 * 100, 0)}% (mínimo ${fmt(res * 100, 0)}%)`, 'Simulado'],
    ['Energia: reserva ao retornar', sobraE >= res, `${fmt(sobraE * 100, 0)}% (mínimo ${fmt(res * 100, 0)}%)`, `Simulado${frio ? `; +${fmt(frio * 100, 0)}% para aquecimento` : ''}`],
    ['Temperatura mínima média do mês', m.tmin_media > -80 ? true : null, `${fmt(m.tmin_media, 1)} °C (máx. média ${fmt(m.tmax_media, 1)} °C)`, 'REMS histórico, Gale'],
    ['Poeira', poeira === 'global' ? false : poeira === 'regional' ? null : true, { limpo: 'céu típico', regional: 'tempestade regional', global: 'tempestade global' }[poeira], 'Cenário escolhido; tempestades globais são mais comuns entre Ls 180° e 360°'],
    ['Radiação estimada da EVA', dose < 0.5, `${fmt(dose, 2)} mSv`, 'Média RAD 0,64 mSv/sol (Gale), proporcional à duração'],
    ['Duração total da EVA', hTotal <= Math.min(capO2, capE) * (1 - res), hm(hTotal * 3600), `${hm(hIda * 3600)} ida + ${hm(hParadas * 3600)} paradas + ${hm(hVolta * 3600)} volta`],
  ];
  const falhas = itens.filter((x) => x[1] === false).length, alertas = itens.filter((x) => x[1] === null).length;
  const [cls, txt] = falhas ? ['nogo', 'NÃO SAIR (no-go)'] : alertas ? ['atencao', 'SAIR COM RESTRIÇÕES'] : ['go', 'SAIR (go)'];
  $('decisao').innerHTML = `<h3>Recomendação do protótipo: <span class="${cls}">${txt}</span></h3><p class="mini">${falhas} critério(s) reprovado(s), ${alertas} em atenção. Decisão de apoio baseada em hipóteses: a decisão real é da equipe de missão.</p>`;
  $('indicadores').innerHTML = [
    [km(c.ida.distancia_m + c.retorno.distancia_m), 'ida + volta'],
    [hm(hTotal * 3600), 'duração estimada'],
    [`${fmt(sobraO2 * 100, 0)}%`, 'O₂ restante (simulado)'],
    [`${fmt(sobraE * 100, 0)}%`, 'energia restante (simulado)'],
    [`${fmt(dose, 2)} mSv`, 'dose estimada'],
  ].map(([v, l]) => `<div class="indicador"><b>${v}</b><small>${l}</small></div>`).join('');
  $('checklist').innerHTML = `<thead><tr><th>Critério</th><th>Situação</th><th>Valor</th><th>Origem</th></tr></thead><tbody>${itens.map(([n, ok, v, o]) => `<tr><td>${n}</td><td class="${ok === true ? 'go' : ok === false ? 'nogo' : 'atencao'}">${ok === true ? 'OK' : ok === false ? 'Reprovado' : 'Atenção'}</td><td>${v}</td><td class="mini">${o}</td></tr>`).join('')}</tbody>`;
  graficos({ hIda, hParadas, hVolta, fatorIda, fatorVolta, extraE, capO2, capE, res }, m);
}

function graficos(s, mesSel) {
  if (!window.Plotly) { setTimeout(() => graficos(s, mesSel), 200); return; }
  const t = [0, s.hIda, s.hIda + s.hParadas, s.hIda + s.hParadas + s.hVolta];
  const o2 = [0, s.hIda * s.fatorIda, s.hIda * s.fatorIda + s.hParadas * 0.9, s.hIda * s.fatorIda + s.hParadas * 0.9 + s.hVolta * s.fatorVolta];
  const en = [0, s.hIda * s.fatorIda, s.hIda * s.fatorIda + s.hParadas, s.hIda * s.fatorIda + s.hParadas + s.hVolta * s.fatorVolta].map((v) => v * s.extraE);
  const pct = (arr, cap) => arr.map((v) => 100 * (1 - v / cap));
  const yO2 = pct(o2, s.capO2), yEn = pct(en, s.capE);
  const ymin = Math.min(0, ...yO2, ...yEn);
  Plotly.react('g-recursos', [
    { x: t, y: yO2, name: 'O₂ restante', mode: 'lines+markers', line: { color: '#60a5fa' } },
    { x: t, y: yEn, name: 'Energia restante', mode: 'lines+markers', line: { color: '#fbbf24' } },
    { x: [0, t[3]], y: [s.res * 100, s.res * 100], name: 'Reserva mínima', mode: 'lines', line: { color: '#f87171', dash: 'dash' } },
  ], { ...TEMA_PLOTLY, height: 280, xaxis: { ...TEMA_PLOTLY.xaxis, title: 'Horas desde a saída (ida → paradas → volta)', type: 'linear', tickformat: '.1f', hoverformat: '.2f', automargin: true }, yaxis: { ...TEMA_PLOTLY.yaxis, title: '% restante', range: [ymin - 5, 105], hoverformat: '.0f' } }, CONFIG_PLOTLY);
  const x = CLIMA_MENSAL.map((m) => `Mês ${m.mes}`);
  Plotly.react('g-clima', [
    { x, y: CLIMA_MENSAL.map((m) => m.tmax_media), name: 'Máx. média (°C)', type: 'scatter', mode: 'lines+markers', line: { color: '#fb923c' } },
    { x, y: CLIMA_MENSAL.map((m) => m.tmin_media), name: 'Mín. média (°C)', type: 'scatter', mode: 'lines+markers', line: { color: '#60a5fa' } },
    { x, y: CLIMA_MENSAL.map((m) => m.pressao_media_pa), name: 'Pressão média (Pa)', type: 'bar', yaxis: 'y2', marker: { color: CLIMA_MENSAL.map((m) => (m.mes === mesSel.mes ? 'rgba(242,121,61,.55)' : 'rgba(148,163,184,.25)')) } },
  ], { ...TEMA_PLOTLY, height: 320, margin: { ...TEMA_PLOTLY.margin, r: 60 }, yaxis: { ...TEMA_PLOTLY.yaxis, title: '°C' }, yaxis2: { title: 'Pa', overlaying: 'y', side: 'right', automargin: true, gridcolor: 'rgba(0,0,0,0)', range: [600, 950] } }, CONFIG_PLOTLY);
}

avaliar();
