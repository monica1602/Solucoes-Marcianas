// Motor de rotas do MarsPath AI (sem dependências; roda no navegador e no Node).
// Os parâmetros vêm de analise/modelo_rotas.py via js/terreno.js.

const VIZ = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function decodificarElevacao(b64, n) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) z[i] = dv.getInt16(i * 2, true) / 10;
  return z;
}

function gradiente(z, w, h, res, r, c) {
  const i = r * w + c;
  let dx, dy;
  if (c === 0) dx = (z[i + 1] - z[i]) / res;
  else if (c === w - 1) dx = (z[i] - z[i - 1]) / res;
  else dx = (z[i + 1] - z[i - 1]) / (2 * res);
  if (r === 0) dy = (z[i + w] - z[i]) / res;
  else if (r === h - 1) dy = (z[i] - z[i - w]) / res;
  else dy = (z[i + w] - z[i - w]) / (2 * res);
  return [dx, dy];
}

export function criarTerreno(grade, elev, p) {
  const w = grade.largura, h = grade.altura, res = grade.resolucao_m, n = w * h;
  const incl = new Float64Array(n), tri = new Float64Array(n), risco = new Float64Array(n);
  const bloq = new Uint8Array(n);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const i = r * w + c;
      const [dx, dy] = gradiente(elev, w, h, res, r, c);
      incl[i] = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
      let s = 0, k = 0;
      for (const [dr, dc] of VIZ) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= h || cc < 0 || cc >= w) continue;
        s += Math.abs(elev[rr * w + cc] - elev[i]);
        k++;
      }
      tri[i] = s / k;
      const ri = Math.min(incl[i] / p.inclinacao_max_graus, 1) ** 2;
      const rg = Math.min(tri[i] / p.rugosidade_ref_m, 1);
      risco[i] = p.peso_inclinacao * ri + p.peso_rugosidade * rg;
      bloq[i] = incl[i] > p.inclinacao_max_graus ? 1 : 0;
    }
  }
  return { grade, p, w, h, res, n, elev, incl, tri, risco, bloq };
}

export function lonLatParaCelula(t, lon, lat) {
  const g = t.grade;
  const c = Math.floor((lon * g.m_por_grau - g.x0_m) / t.res);
  const r = Math.floor((g.y0_m - lat * g.m_por_grau) / t.res);
  return Math.min(t.h - 1, Math.max(0, r)) * t.w + Math.min(t.w - 1, Math.max(0, c));
}

export function celulaParaLonLat(t, i) {
  const g = t.grade, r = Math.floor(i / t.w), c = i % t.w;
  return [(g.x0_m + (c + 0.5) * t.res) / g.m_por_grau, (g.y0_m - (r + 0.5) * t.res) / g.m_por_grau];
}

export function velocidadeKmh(p, declive) {
  return p.velocidade_max_kmh * Math.exp(-3.5 * Math.abs(declive + 0.05));
}

// Retorna [distância 3D (m), tempo (s), custo de risco] do passo a→b.
export function custosAresta(t, a, b, dh) {
  const dz = t.elev[b] - t.elev[a];
  const dist = Math.hypot(dh, dz);
  const tempo = dist / (velocidadeKmh(t.p, dz / dh) / 3.6);
  return [dist, tempo, tempo * (1 + t.p.alfa_risco * t.risco[b])];
}

const MODO_IDX = { curta: 0, segura: 2 };

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const pa = (i - 1) >> 1;
      if (k[pa] <= key) break;
      k[i] = k[pa]; v[i] = v[pa]; i = pa;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop();
    const n = k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let m = 2 * i + 1;
        if (m >= n) break;
        if (m + 1 < n && k[m + 1] < k[m]) m++;
        if (k[m] >= lk) break;
        k[i] = k[m]; v[i] = v[m]; i = m;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

function dentro(lim, r, c) {
  return !lim || (r >= lim.r0 && r <= lim.r1 && c >= lim.c0 && c <= lim.c1);
}

// Busca A* entre duas células. modo: 'curta' (distância) ou 'segura' (tempo × risco).
export function buscar(t, origem, destino, modo = 'segura', limites = null) {
  const { w, res } = t, idx = MODO_IDX[modo];
  const vmax = t.p.velocidade_max_kmh / 3.6;
  const g = new Float64Array(t.n).fill(Infinity);
  const prev = new Int32Array(t.n).fill(-1);
  const fechado = new Uint8Array(t.n);
  const rd = Math.floor(destino / w), cd = destino % w;
  const heur = (i) => {
    const d = Math.hypot(Math.floor(i / w) - rd, (i % w) - cd) * res;
    return modo === 'curta' ? d : d / vmax;
  };
  const heap = new Heap();
  g[origem] = 0;
  heap.push(heur(origem), origem);
  while (heap.size) {
    const u = heap.pop();
    if (fechado[u]) continue;
    if (u === destino) break;
    fechado[u] = 1;
    const ru = Math.floor(u / w), cu = u % w;
    for (const [dr, dc] of VIZ) {
      const rv = ru + dr, cv = cu + dc;
      if (rv < 0 || rv >= t.h || cv < 0 || cv >= w || !dentro(limites, rv, cv)) continue;
      const v = rv * w + cv;
      if (fechado[v] || (t.bloq[v] && v !== destino)) continue;
      const custo = g[u] + custosAresta(t, u, v, dr && dc ? res * Math.SQRT2 : res)[idx];
      if (custo < g[v]) {
        g[v] = custo; prev[v] = u;
        heap.push(custo + heur(v), v);
      }
    }
  }
  if (!Number.isFinite(g[destino])) return null;
  const caminho = [];
  for (let i = destino; i !== -1; i = prev[i]) caminho.push(i);
  caminho.reverse();
  return { modo, custo: g[destino], caminho, ...estatisticas(t, caminho) };
}

// Dijkstra a partir de uma célula. reverso=true calcula o custo de cada célula ATÉ a fonte
// (usado no modo emergência: tempo de retorno à base de qualquer ponto).
export function dijkstra(t, fonte, { reverso = false, alvos = null, limites = null } = {}) {
  const { w, res } = t;
  const custo = new Float64Array(t.n).fill(Infinity);
  const tempo = new Float64Array(t.n).fill(Infinity);
  const prox = new Int32Array(t.n).fill(-1);
  const fechado = new Uint8Array(t.n);
  const faltam = alvos ? new Set(alvos) : null;
  const heap = new Heap();
  custo[fonte] = 0; tempo[fonte] = 0;
  heap.push(0, fonte);
  while (heap.size) {
    const u = heap.pop();
    if (fechado[u]) continue;
    fechado[u] = 1;
    if (faltam) { faltam.delete(u); if (!faltam.size) break; }
    const ru = Math.floor(u / w), cu = u % w;
    for (const [dr, dc] of VIZ) {
      const rv = ru + dr, cv = cu + dc;
      if (rv < 0 || rv >= t.h || cv < 0 || cv >= w || !dentro(limites, rv, cv)) continue;
      const v = rv * w + cv;
      if (fechado[v]) continue;
      const dh = dr && dc ? res * Math.SQRT2 : res;
      // Pisar numa célula bloqueada é proibido; sair dela (ponto inicial) é permitido.
      if (reverso ? t.bloq[u] && u !== fonte : t.bloq[v] && !(faltam && faltam.has(v))) continue;
      const [, tp, cr] = reverso ? custosAresta(t, v, u, dh) : custosAresta(t, u, v, dh);
      if (custo[u] + cr < custo[v]) {
        custo[v] = custo[u] + cr; tempo[v] = tempo[u] + tp; prox[v] = u;
        heap.push(custo[v], v);
      }
    }
  }
  return { fonte, reverso, custo, tempo, prox };
}

// Caminho entre a fonte de um Dijkstra e a célula i (ordem do deslocamento).
export function caminhoDijkstra(d, i) {
  if (!Number.isFinite(d.custo[i])) return null;
  const cam = [];
  for (let k = i; k !== -1; k = d.prox[k]) cam.push(k);
  return d.reverso ? cam : cam.reverse();
}

export function estatisticas(t, caminho) {
  let dist = 0, tempo = 0, subida = 0, descida = 0, somaRisco = 0, riscoMax = 0, inclMax = 0;
  for (let k = 0; k < caminho.length; k++) {
    const b = caminho[k];
    riscoMax = Math.max(riscoMax, t.risco[b]);
    inclMax = Math.max(inclMax, t.incl[b]);
    if (k === 0) continue;
    const a = caminho[k - 1];
    const diag = Math.floor(a / t.w) !== Math.floor(b / t.w) && a % t.w !== b % t.w;
    const [d, tp] = custosAresta(t, a, b, diag ? t.res * Math.SQRT2 : t.res);
    dist += d; tempo += tp; somaRisco += t.risco[b] * d;
    const dz = t.elev[b] - t.elev[a];
    if (dz > 0) subida += dz; else descida -= dz;
  }
  return {
    distancia_m: dist, tempo_s: tempo, subida_m: subida, descida_m: descida,
    risco_medio: dist ? somaRisco / dist : t.risco[caminho[0]], risco_max: riscoMax, inclinacao_max: inclMax,
  };
}

export function perfil(t, caminho) {
  const d = [0], z = [t.elev[caminho[0]]], incl = [t.incl[caminho[0]]];
  for (let k = 1; k < caminho.length; k++) {
    const a = caminho[k - 1], b = caminho[k];
    const diag = Math.floor(a / t.w) !== Math.floor(b / t.w) && a % t.w !== b % t.w;
    d.push(d[k - 1] + (diag ? t.res * Math.SQRT2 : t.res));
    z.push(t.elev[b]); incl.push(t.incl[b]);
  }
  return { d, z, incl };
}

// Rota de maior valor científico dentro do orçamento de tempo da caminhada (ida + paradas + retorno).
// Heurística gulosa de inserção: a cada passo insere o ponto com maior valor por minuto extra.
export function rotaCientifica(t, origem, destino, pontos, { orcamento_s, retorno_s, max_candidatos = 10, max_paradas = 5 }) {
  const vmax = t.p.velocidade_max_kmh / 3.6, parada = t.p.parada_min * 60;
  const dl = (a, b) => Math.hypot(Math.floor(a / t.w) - Math.floor(b / t.w), (a % t.w) - (b % t.w)) * t.res;
  const otimistaDireto = dl(origem, destino) / vmax;
  const candidatos = pontos
    .filter((pt) => pt.celula !== origem && pt.celula !== destino && !t.bloq[pt.celula])
    .map((pt) => ({ ...pt, desvio: (dl(origem, pt.celula) + dl(pt.celula, destino)) / vmax - otimistaDireto + parada }))
    .filter((pt) => pt.desvio + otimistaDireto + retorno_s <= orcamento_s)
    .sort((a, b) => b.valor / b.desvio - a.valor / a.desvio)
    .slice(0, max_candidatos);
  const nos = [origem, destino, ...candidatos.map((c) => c.celula)];
  const unicos = [...new Set(nos)];
  const arvores = new Map();
  for (const f of unicos) {
    if (f === destino && f !== origem) continue;
    arvores.set(f, dijkstra(t, f, { alvos: unicos.filter((x) => x !== f) }));
  }
  const tp = (a, b) => (a === b ? 0 : arvores.get(a).tempo[b]);
  const seq = [origem, destino];
  const escolhidos = [];
  let total = tp(origem, destino) + retorno_s;
  if (!Number.isFinite(total) || total > orcamento_s) return null;
  const restantes = new Set(candidatos.map((_, i) => i));
  while (escolhidos.length < max_paradas) {
    let melhor = null;
    for (const i of restantes) {
      const c = candidatos[i].celula;
      for (let k = 0; k < seq.length - 1; k++) {
        const extra = tp(seq[k], c) + tp(c, seq[k + 1]) - tp(seq[k], seq[k + 1]) + parada;
        if (!Number.isFinite(extra) || total + extra > orcamento_s) continue;
        const razao = candidatos[i].valor / Math.max(extra, 1);
        if (!melhor || razao > melhor.razao) melhor = { i, k, extra, razao };
      }
    }
    if (!melhor) break;
    seq.splice(melhor.k + 1, 0, candidatos[melhor.i].celula);
    escolhidos.splice(melhor.k, 0, candidatos[melhor.i]);
    total += melhor.extra;
    restantes.delete(melhor.i);
  }
  const caminho = [], indices_paradas = [];
  for (let k = 0; k < seq.length - 1; k++) {
    const seg = caminhoDijkstra(arvores.get(seq[k]), seq[k + 1]);
    caminho.push(...(k ? seg.slice(1) : seg));
    if (k < escolhidos.length) indices_paradas.push(caminho.length - 1);
  }
  const est = estatisticas(t, caminho);
  const valor = escolhidos.reduce((s, c) => s + c.valor, 0);
  return { modo: 'cientifica', caminho, paradas: escolhidos, indices_paradas, valor, ...est,
    tempo_paradas_s: escolhidos.length * parada, tempo_total_eva_s: est.tempo_s + escolhidos.length * parada + retorno_s };
}

// O retorno vai do destino à base (habitat); por padrão a base é a própria partida.
export function planejarRotas(t, origem, destino, pontos, { orcamento_h = 6, max_paradas = 5, base = origem } = {}) {
  const curta = buscar(t, origem, destino, 'curta');
  const segura = buscar(t, origem, destino, 'segura');
  const retorno = destino === base ? { caminho: [destino], ...estatisticas(t, [destino]) } : buscar(t, destino, base, 'segura');
  if (!curta || !segura || !retorno) return null;
  const cientifica = rotaCientifica(t, origem, destino, pontos, { orcamento_s: orcamento_h * 3600, retorno_s: retorno.tempo_s, max_paradas });
  for (const r of [curta, segura]) r.tempo_total_eva_s = r.tempo_s + retorno.tempo_s;
  return { curta, segura, cientifica, retorno, orcamento_h };
}

// Classificação qualitativa do risco estimado (limiares do protótipo).
export function nivelRisco(r) {
  if (r < 0.15) return { nivel: 'baixo', cor: '#4ade80' };
  if (r < 0.35) return { nivel: 'moderado', cor: '#fbbf24' };
  if (r < 0.6) return { nivel: 'alto', cor: '#fb923c' };
  return { nivel: 'muito alto', cor: '#f87171' };
}
