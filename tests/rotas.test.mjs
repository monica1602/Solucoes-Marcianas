import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PARAMETROS, GRADE, ELEVACAO_DM_B64 } from '../js/terreno.js';
import { BASE, PONTOS } from '../js/ciencia.js';
import * as M from '../js/motor.js';

const ref = JSON.parse(readFileSync(new URL('./referencia_rotas.json', import.meta.url)));
const t = M.criarTerreno(GRADE, M.decodificarElevacao(ELEVACAO_DM_B64, GRADE.largura * GRADE.altura), PARAMETROS);
const cel = (o) => o.linha * t.w + o.coluna;
const origem = cel(ref.origem), destino = cel(ref.destino);
const pontos = PONTOS.map((p) => ({ ...p, celula: M.lonLatParaCelula(t, p.lon, p.lat) }));
const perto = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test('grade e coordenadas são consistentes', () => {
  assert.equal(t.n, GRADE.largura * GRADE.altura);
  assert.equal(M.lonLatParaCelula(t, BASE.lon, BASE.lat), origem);
  const [lon, lat] = M.celulaParaLonLat(t, origem);
  assert.equal(M.lonLatParaCelula(t, lon, lat), origem);
  assert.ok(GRADE.elev_min_m < -2500 && GRADE.elev_max_m > -1800);
});

test('velocidade de Tobler escalada tem máximo em declive de -5 %', () => {
  assert.ok(perto(M.velocidadeKmh(PARAMETROS, -0.05), PARAMETROS.velocidade_max_kmh));
  assert.ok(M.velocidadeKmh(PARAMETROS, 0.2) < M.velocidadeKmh(PARAMETROS, 0));
});

for (const [nome, a, b, modo] of [['curta', origem, destino, 'curta'], ['segura', origem, destino, 'segura'], ['retorno', destino, origem, 'segura']]) {
  test(`rota ${nome} igual à referência NetworkX`, () => {
    const r = M.buscar(t, a, b, modo, ref.limites);
    assert.ok(r, 'rota encontrada');
    assert.ok(perto(r.custo, ref.rotas[nome].custo), `${r.custo} vs ${ref.rotas[nome].custo}`);
  });
}

test('rota de menor risco tem risco médio menor que a mais curta, que é a menor distância', () => {
  const R = M.planejarRotas(t, origem, destino, pontos, { orcamento_h: 6 });
  assert.ok(R.curta.distancia_m <= R.segura.distancia_m + 1e-9);
  assert.ok(R.segura.risco_medio < R.curta.risco_medio);
  assert.ok(R.segura.caminho.every((i, k) => k === R.segura.caminho.length - 1 || !t.bloq[i]));
  assert.equal(R.retorno.caminho[0], destino);
  assert.equal(R.retorno.caminho.at(-1), origem);
});

test('rota científica respeita orçamento e limite de paradas', () => {
  for (const orcamento_h of [3, 4, 6]) {
    const R = M.planejarRotas(t, origem, destino, pontos, { orcamento_h, max_paradas: 4 });
    const c = R.cientifica;
    assert.ok(c.paradas.length <= 4);
    assert.ok(c.tempo_total_eva_s <= orcamento_h * 3600 + 1e-6);
    assert.equal(c.caminho[0], origem);
    assert.equal(c.caminho.at(-1), destino);
    for (const p of c.paradas) assert.ok(c.caminho.includes(p.celula));
  }
  const folgado = M.planejarRotas(t, origem, destino, pontos, { orcamento_h: 6 }).cientifica;
  assert.ok(folgado.valor > 0 && folgado.paradas.length > 0);
});

test('mapa de retorno (emergência) concorda com A* de menor risco', () => {
  const e = M.dijkstra(t, origem, { reverso: true });
  const r = M.buscar(t, destino, origem, 'segura');
  assert.ok(perto(e.custo[destino], r.custo));
  const cam = M.caminhoDijkstra(e, destino);
  assert.equal(cam[0], destino);
  assert.equal(cam.at(-1), origem);
});

test('níveis de risco cobrem o intervalo', () => {
  assert.equal(M.nivelRisco(0.05).nivel, 'baixo');
  assert.equal(M.nivelRisco(0.9).nivel, 'muito alto');
});

test('rota científica é nula quando nem a ida e volta direta cabe no orçamento', () => {
  const R = M.planejarRotas(t, origem, destino, pontos, { orcamento_h: 2 });
  assert.ok(R.segura.tempo_total_eva_s > 2 * 3600);
  assert.equal(R.cientifica, null);
});

test('retorno termina na base mesmo com partida diferente', () => {
  const outra = pontos.find((p) => p.id === 'rochette').celula;
  const R = M.planejarRotas(t, outra, destino, pontos, { orcamento_h: 6, base: origem });
  assert.equal(R.retorno.caminho[0], destino);
  assert.equal(R.retorno.caminho.at(-1), origem);
});

test('índices das paradas seguem a ordem de visita ao longo do caminho', () => {
  const c = M.planejarRotas(t, origem, destino, pontos, { orcamento_h: 6 }).cientifica;
  assert.equal(c.indices_paradas.length, c.paradas.length);
  c.indices_paradas.forEach((j, k) => {
    assert.equal(c.caminho[j], c.paradas[k].celula);
    if (k) assert.ok(j > c.indices_paradas[k - 1]);
  });
});
