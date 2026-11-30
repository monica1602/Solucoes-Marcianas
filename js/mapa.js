// Visualizador do mapa marciano em <canvas>: imagem CTX + camadas da grade + vetores.
import { celulaParaLonLat, lonLatParaCelula } from './motor.js';

const lerp = (a, b, f) => a + (b - a) * f;
function rampa(paradas, x) {
  if (x <= paradas[0][0]) return paradas[0][1];
  for (let k = 1; k < paradas.length; k++) {
    if (x <= paradas[k][0]) {
      const [x0, c0] = paradas[k - 1], [x1, c1] = paradas[k], f = (x - x0) / (x1 - x0);
      return c0.map((v, i) => lerp(v, c1[i], f));
    }
  }
  return paradas.at(-1)[1];
}

export const CAMADAS = {
  nenhuma: { nome: 'Só imagem CTX' },
  elevacao: { nome: 'Elevação (CTX DTM)', legenda: 'linear-gradient(90deg,#1e3a5f,#3b7a8c,#b9a36a,#e07b39,#fff3d6)', min: 'baixa', max: 'alta' },
  inclinacao: { nome: 'Inclinação', legenda: 'linear-gradient(90deg,rgba(74,222,128,.2),#fbbf24,#f97316,#dc2626)', min: '0°', max: '≥ 25° (bloqueado)' },
  rugosidade: { nome: 'Rugosidade (TRI)', legenda: 'linear-gradient(90deg,rgba(68,1,84,.2),#3b528b,#21918c,#5ec962,#fde725)', min: '0 m', max: '≥ 5 m' },
  risco: { nome: 'Risco estimado', legenda: 'linear-gradient(90deg,rgba(74,222,128,.25),#fbbf24,#fb923c,#f87171)', min: 'baixo', max: 'muito alto' },
  retorno: { nome: 'Tempo de retorno à base', legenda: 'linear-gradient(90deg,#4ade80,#a3e635,#fbbf24,#fb923c,#f87171,#7f1d1d)', min: '0 h', max: '≥ orçamento' },
};

export function corCamada(t, nome, i, extra = {}) {
  if (nome === 'elevacao') {
    const f = (t.elev[i] - t.grade.elev_min_m) / (t.grade.elev_max_m - t.grade.elev_min_m);
    const c = rampa([[0, [30, 58, 95]], [0.25, [59, 122, 140]], [0.5, [185, 163, 106]], [0.75, [224, 123, 57]], [1, [255, 243, 214]]], f);
    return [...c, 200];
  }
  if (nome === 'inclinacao') {
    const s = t.incl[i];
    if (t.bloq[i]) return [160, 20, 60, 235];
    return [...rampa([[0, [74, 222, 128]], [10, [251, 191, 36]], [18, [249, 115, 22]], [25, [220, 38, 38]]], s), s < 4 ? 40 : 190];
  }
  if (nome === 'rugosidade') {
    const f = Math.min(t.tri[i] / t.p.rugosidade_ref_m, 1);
    return [...rampa([[0, [68, 1, 84]], [0.25, [59, 82, 139]], [0.5, [33, 145, 140]], [0.75, [94, 201, 98]], [1, [253, 231, 37]]], f), f < 0.15 ? 40 : 190];
  }
  if (nome === 'risco') {
    if (t.bloq[i]) return [160, 20, 60, 235];
    const r = t.risco[i];
    return [...rampa([[0, [74, 222, 128]], [0.15, [251, 191, 36]], [0.35, [251, 146, 60]], [0.6, [248, 113, 113]]], r), r < 0.08 ? 35 : 185];
  }
  if (nome === 'retorno') {
    const tempo = extra.tempo?.[i], lim = extra.limite_s ?? 6 * 3600;
    if (!Number.isFinite(tempo)) return [60, 60, 70, 200];
    if (tempo > lim) return [127, 29, 29, 170];
    const f = tempo / lim;
    const faixa = Math.floor(tempo / 900) % 2 === 0 ? 1 : 0.85;
    return [...rampa([[0, [74, 222, 128]], [0.3, [163, 230, 53]], [0.55, [251, 191, 36]], [0.8, [251, 146, 60]], [1, [248, 113, 113]]], f).map((v) => v * faixa), 165];
  }
  return [0, 0, 0, 0];
}

export class MapaMarte {
  constructor(el, terreno, { imagem = 'img/jezero_ctx.jpg', aoClicar = null, aoPassar = null } = {}) {
    this.el = el; this.t = terreno; this.aoClicar = aoClicar; this.aoPassar = aoPassar;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mapa-canvas';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Mapa da cratera Jezero, Marte, com camadas de terreno e rotas');
    el.append(this.canvas);
    this.camada = 'nenhuma'; this.opacidade = 0.65; this.extra = {};
    this.vetores = { rotas: [], pontos: [], marcadores: [], trajeto: null };
    this.overlay = document.createElement('canvas');
    this.overlay.width = terreno.w; this.overlay.height = terreno.h;
    this.img = new Image();
    this.img.onload = () => this.desenhar();
    this.img.src = imagem;
    this.zoom = 1; this.ox = 0; this.oy = 0;
    this.#interacao();
    new ResizeObserver(() => this.ajustar()).observe(el);
    this.ajustar();
  }

  ajustar() {
    const larg = this.el.clientWidth || 800;
    const alt = Math.round((larg * this.t.h) / this.t.w);
    const dpr = window.devicePixelRatio || 1;
    this.canvas.style.height = `${alt}px`;
    this.canvas.width = Math.round(larg * dpr); this.canvas.height = Math.round(alt * dpr);
    this.escalaBase = (larg * dpr) / this.t.w;
    this.#limitar();
    this.desenhar();
  }

  definirCamada(nome, extra = {}) { this.camada = nome; this.extra = extra; this.#gerarOverlay(); this.desenhar(); }
  definirOpacidade(o) { this.opacidade = o; this.desenhar(); }
  definir(chave, valor) { this.vetores[chave] = valor; this.desenhar(); }

  #gerarOverlay() {
    const ctx = this.overlay.getContext('2d');
    const im = ctx.createImageData(this.t.w, this.t.h);
    if (this.camada !== 'nenhuma') {
      for (let i = 0; i < this.t.n; i++) {
        const c = corCamada(this.t, this.camada, i, this.extra);
        im.data.set([c[0], c[1], c[2], c[3]], i * 4);
      }
    }
    ctx.putImageData(im, 0, 0);
  }

  // Converte índice de célula ou [lon, lat] em pixels do canvas.
  px(i) {
    const r = Math.floor(i / this.t.w) + 0.5, c = (i % this.t.w) + 0.5;
    const s = this.escalaBase * this.zoom;
    return [c * s + this.ox, r * s + this.oy];
  }
  pxLonLat(lon, lat) {
    const g = this.t.grade, s = this.escalaBase * this.zoom;
    return [((lon * g.m_por_grau - g.x0_m) / this.t.res) * s + this.ox, ((g.y0_m - lat * g.m_por_grau) / this.t.res) * s + this.oy];
  }
  celulaEm(xCss, yCss) {
    const dpr = window.devicePixelRatio || 1, s = this.escalaBase * this.zoom;
    const c = Math.floor((xCss * dpr - this.ox) / s), r = Math.floor((yCss * dpr - this.oy) / s);
    if (c < 0 || r < 0 || c >= this.t.w || r >= this.t.h) return null;
    return r * this.t.w + c;
  }

  desenhar() {
    const ctx = this.canvas.getContext('2d');
    const s = this.escalaBase * this.zoom, W = this.t.w * s, H = this.t.h * s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0d0f17';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.img.complete && this.img.naturalWidth) ctx.drawImage(this.img, this.ox, this.oy, W, H);
    if (this.camada !== 'nenhuma') {
      ctx.globalAlpha = this.opacidade;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.overlay, this.ox, this.oy, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 1;
    }
    const dpr = window.devicePixelRatio || 1;
    const tr = this.vetores.trajeto;
    if (tr) {
      ctx.beginPath();
      tr.forEach(([lon, lat], k) => { const [x, y] = this.pxLonLat(lon, lat); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5 * dpr; ctx.setLineDash([4 * dpr, 4 * dpr]); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const rota of this.vetores.rotas) {
      if (!rota?.caminho) continue;
      ctx.beginPath();
      rota.caminho.forEach((i, k) => { const [x, y] = this.px(i); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = (rota.largura ?? 3) * dpr + 3 * dpr; ctx.stroke();
      ctx.strokeStyle = rota.cor; ctx.lineWidth = (rota.largura ?? 3) * dpr;
      if (rota.tracejado) ctx.setLineDash([7 * dpr, 6 * dpr]);
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const p of this.vetores.pontos) {
      const [x, y] = this.px(p.celula);
      ctx.beginPath(); ctx.arc(x, y, (p.raio ?? 5) * dpr, 0, Math.PI * 2);
      ctx.fillStyle = p.cor ?? '#fde68a'; ctx.fill();
      ctx.lineWidth = 1.5 * dpr; ctx.strokeStyle = '#111'; ctx.stroke();
      if (p.rotulo && this.zoom >= (p.zoomRotulo ?? 1.6)) {
        ctx.font = `${11 * dpr}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 3 * dpr;
        ctx.strokeText(p.rotulo, x + 7 * dpr, y - 6 * dpr); ctx.fillText(p.rotulo, x + 7 * dpr, y - 6 * dpr);
      }
    }
    for (const m of this.vetores.marcadores) {
      const [x, y] = this.px(m.celula);
      ctx.font = `bold ${12 * dpr}px system-ui, sans-serif`;
      ctx.beginPath(); ctx.arc(x, y, 9 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = m.cor; ctx.fill(); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.texto, x, y + 0.5);
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }
    this.#escala(ctx, s, dpr);
  }

  #escala(ctx, s, dpr) {
    const metros = [250, 500, 1000, 2000, 5000].find((m) => (m / this.t.res) * s > 70 * dpr) ?? 5000;
    const L = (metros / this.t.res) * s, x = 12 * dpr, y = this.canvas.height - 14 * dpr;
    ctx.fillStyle = 'rgba(13,15,23,.75)'; ctx.fillRect(x - 6 * dpr, y - 20 * dpr, L + 12 * dpr, 28 * dpr);
    ctx.fillStyle = '#fff'; ctx.fillRect(x, y, L, 3 * dpr);
    ctx.font = `${11 * dpr}px system-ui, sans-serif`;
    ctx.fillText(metros >= 1000 ? `${metros / 1000} km` : `${metros} m`, x, y - 6 * dpr);
    ctx.fillText('N ↑', x + L - 24 * dpr, y - 6 * dpr);
  }

  #limitar() {
    const s = this.escalaBase * this.zoom, W = this.t.w * s, H = this.t.h * s;
    this.ox = Math.min(0, Math.max(this.canvas.width - W, this.ox));
    this.oy = Math.min(0, Math.max(this.canvas.height - H, this.oy));
  }

  zoomEm(fator, xCss, yCss) {
    const dpr = window.devicePixelRatio || 1;
    const novo = Math.min(12, Math.max(1, this.zoom * fator));
    const x = (xCss ?? this.canvas.width / dpr / 2) * dpr, y = (yCss ?? this.canvas.height / dpr / 2) * dpr;
    this.ox = x - ((x - this.ox) * novo) / this.zoom; this.oy = y - ((y - this.oy) * novo) / this.zoom;
    this.zoom = novo; this.#limitar(); this.desenhar();
  }
  centralizar(i, zoom = 3) {
    this.zoom = zoom;
    const s = this.escalaBase * zoom;
    this.ox = this.canvas.width / 2 - ((i % this.t.w) + 0.5) * s;
    this.oy = this.canvas.height / 2 - (Math.floor(i / this.t.w) + 0.5) * s;
    this.#limitar(); this.desenhar();
  }
  reiniciar() { this.zoom = 1; this.ox = 0; this.oy = 0; this.desenhar(); }

  #interacao() {
    const cv = this.canvas;
    let arrasto = null;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomEm(e.deltaY < 0 ? 1.25 : 0.8, e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener('pointerdown', (e) => { arrasto = { x: e.clientX, y: e.clientY, ox: this.ox, oy: this.oy, moveu: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (arrasto) {
        const dpr = window.devicePixelRatio || 1, dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) arrasto.moveu = true;
        if (arrasto.moveu) { this.ox = arrasto.ox + dx * dpr; this.oy = arrasto.oy + dy * dpr; this.#limitar(); this.desenhar(); }
      }
      if (this.aoPassar) this.aoPassar(this.celulaEm(e.offsetX, e.offsetY), e);
    });
    cv.addEventListener('pointerup', (e) => {
      if (arrasto && !arrasto.moveu && this.aoClicar) { const i = this.celulaEm(e.offsetX, e.offsetY); if (i !== null) this.aoClicar(i, e); }
      arrasto = null;
    });
    cv.addEventListener('pointerleave', () => this.aoPassar?.(null));
    const ctr = document.createElement('div');
    ctr.className = 'mapa-controles';
    ctr.innerHTML = '<button type="button" aria-label="Aproximar">+</button><button type="button" aria-label="Afastar">−</button><button type="button" aria-label="Ver mapa inteiro">⤢</button>';
    const [mais, menos, tudo] = ctr.querySelectorAll('button');
    mais.onclick = () => this.zoomEm(1.5); menos.onclick = () => this.zoomEm(1 / 1.5); tudo.onclick = () => this.reiniciar();
    this.el.append(ctr);
  }
}

export function descreverCelula(t, i) {
  if (i === null || i === undefined) return '';
  const [lon, lat] = celulaParaLonLat(t, i);
  return `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° L · elevação ${t.elev[i].toFixed(0)} m · inclinação ${t.incl[i].toFixed(1)}° · rugosidade ${t.tri[i].toFixed(1)} m · risco ${t.risco[i].toFixed(2)}${t.bloq[i] ? ' · BLOQUEADO' : ''}`;
}
export { lonLatParaCelula };
