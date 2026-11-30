import { TERRENO as T, BASE, PONTOS_CEL, PONTO_POR_ID, CELULA_BASE, esc, km, hm, fmt } from './comum.js';
import { planejarRotas, nivelRisco } from './motor.js';

const destino = PONTO_POR_ID['wildcat-ridge'];
const r = planejarRotas(T, CELULA_BASE, destino.celula, PONTOS_CEL, { orcamento_h: 6, max_paradas: 3 });
const el = document.getElementById('simulacao');
if (!r || !r.cientifica) {
  el.innerHTML = '<p class="nogo">Não foi possível calcular a simulação.</p>';
} else {
  const c = r.cientifica, ret = r.retorno;
  const paradas = [...c.paradas];
  const nv = (x) => { const n = nivelRisco(x); return `<span class="nivel" style="background:${n.cor}">${n.nivel}</span>`; };
  const objetivo = (p) => (p.valor >= 5 ? 'examinar e documentar rochas sedimentares formadas em ambiente com água; avaliar potencial de bioassinaturas' : p.valor >= 4 ? 'registrar rocha ígnea do assoalho para datação e contexto' : 'caracterizar o material superficial');
  el.innerHTML = `<div class="tabela-rolagem"><table><tbody>
    <tr><th>1. Região</th><td>Cratera Jezero, frente do delta (recorte de ~13,6 × 6,2 km, DTM CTX 20 m)</td></tr>
    <tr><th>2. Partida hipotética</th><td>${esc(BASE.nome)} – ${esc(BASE.nota)}</td></tr>
    <tr><th>3–4. Pontos de interesse e objetivos</th><td><ol>${paradas.map((p) => `<li><b>${esc(p.nome)}</b> (${esc(p.tipo)}): ${objetivo(p)}.</li>`).join('')}<li><b>${esc(destino.nome)}</b> (destino, ${esc(destino.tipo)}): ${objetivo(destino)}.</li></ol></td></tr>
    <tr><th>5. Rota planejada</th><td>Rota de maior valor científico: base → ${paradas.map((p) => esc(p.nome)).join(' → ')} → ${esc(destino.nome)} → base.</td></tr>
    <tr><th>6. Distância estimada</th><td>${km(c.distancia_m)} de ida (com paradas) + ${km(ret.distancia_m)} de retorno = ${km(c.distancia_m + ret.distancia_m)}</td></tr>
    <tr><th>7. Tempo estimado</th><td>${hm(c.tempo_s)} de deslocamento na ida + ${hm(c.tempo_paradas_s)} de paradas (${T.p.parada_min} min cada) + ${hm(ret.tempo_s)} de retorno = <b>${hm(c.tempo_total_eva_s)}</b>. Hipótese: velocidade máxima de ${fmt(T.p.velocidade_max_kmh, 1)} km/h reduzida pela inclinação (Tobler).</td></tr>
    <tr><th>8. Riscos identificados</th><td>Risco médio ${nv(c.risco_medio)} (${fmt(c.risco_medio, 2)}), pior trecho ${nv(c.risco_max)} com inclinação de até ${fmt(c.inclinacao_max, 1)}°; subida acumulada de ${fmt(c.subida_m, 0)} m. Obstáculos menores que ~40–60 m não são detectados pelo DTM.</td></tr>
    <tr><th>9. Recursos necessários</th><td>Cenário simulado: traje com 8 h de O₂ e bateria e reserva mínima de 25% → ver <a href="marssafe.html">MarsSafe</a>. Ferramentas de amostragem e câmera para documentar ${paradas.length + 1} locais.</td></tr>
    <tr><th>10. Caminho de retorno</th><td>${km(ret.distancia_m)}, ${hm(ret.tempo_s)}, risco médio ${nv(ret.risco_medio)}, calculado no sentido inverso.</td></tr>
    <tr><th>11. Possíveis imprevistos</th><td>Rochas não mapeadas, areia fofa, tempestade de poeira regional, falha de comunicação, consumo de O₂ acima do previsto.</td></tr>
    <tr><th>12. Decisões apoiadas</th><td>Antes: escolher a rota e o número de paradas que cabem no orçamento. Durante: comparar a folga com o tempo de retorno (modo exploração) e, se preciso, acionar o retorno de emergência a partir da posição atual.</td></tr>
  </tbody></table></div>
  <p><a class="botao" href="marspath.html">Abrir no MarsPath AI</a></p>`;
}
