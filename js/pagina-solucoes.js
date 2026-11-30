import { CRITERIOS, SOLUCOES, pontuar } from './conteudo.js';
import { esc, fmt } from './comum.js';

const $ = (s) => document.getElementById(s);
const pesos = CRITERIOS.map((c) => [...c]);

$('pesos').innerHTML = pesos.map(([k, n, w, j]) => `<div><label for="w-${k}">${n}</label><div class="peso"><input type="range" id="w-${k}" min="0" max="0.3" step="0.01" value="${w}"><output id="w-${k}-v">${Math.round(w * 100)}%</output></div><p class="mini">${j}</p></div>`).join('');
pesos.forEach((p) => {
  const el = $(`w-${p[0]}`);
  el.oninput = () => { p[2] = +el.value; tabela(); };
});

function tabela() {
  const soma = pesos.reduce((a, p) => a + p[2], 0) || 1;
  pesos.forEach((p) => { $(`w-${p[0]}-v`).textContent = `${Math.round((p[2] / soma) * 100)}%`; });
  const ord = SOLUCOES.map((s) => ({ s, nota: pontuar(s, pesos) })).sort((a, b) => b.nota - a.nota);
  $('matriz').innerHTML = `<caption class="sr">Matriz de avaliação</caption><thead><tr><th>#</th><th>Proposta</th>${pesos.map(([, n]) => `<th class="mini">${n}</th>`).join('')}<th>Pontuação</th></tr></thead><tbody>${ord.map(({ s, nota }, i) => `<tr><td>${i + 1}</td><th scope="row"><a href="#${s.id}">${esc(s.nome)}</a></th>${pesos.map(([k]) => `<td class="n n${s.notas[k]}">${s.notas[k]}</td>`).join('')}<td><b>${fmt(nota, 2)}</b><div class="barra-s"><i style="width:${(nota / 5) * 100}%"></i></div></td></tr>`).join('')}</tbody>`;
  const top = ord.slice(0, 4).map((x) => x.s.nome);
  $('top3').innerHTML = `<b>Classificação atual:</b> ${top.slice(0, 3).map(esc).join(', ')}. Com os pesos iniciais, o <b>Return Guardian</b> fica em 2º lugar, mas ele reutiliza todo o grafo do MarsPath AI e foi incorporado a ele (camada de tempo de retorno e modo emergência). Por isso, as três propostas selecionadas para desenvolvimento são <b>MarsPath AI</b>, <b>MarsScience Explorer</b> e <b>MarsSafe</b>, que compartilham o mesmo pipeline de dados, grafo de terreno e motor de rotas.`;
}

$('cards').innerHTML = SOLUCOES.map((s, i) => `<article class="cartao" id="${s.id}">
  <span class="selo ${s.status.startsWith('implementado') ? 'st-estabelecido' : 'st-candidato'}">${esc(s.status)}</span>
  <h3>${i + 1}. ${esc(s.nome)}: ${esc(s.subtitulo)}</h3>
  <p>${esc(s.conceito)}</p>
  <p><b>Problema:</b> ${esc(s.problema)}</p>
  <p><b>Público:</b> ${esc(s.publico)}</p>
  <details><summary>Funcionamento, dados e tecnologias</summary>
    <p>${esc(s.funcionamento)}</p>
    <p><b>Funcionalidades:</b></p><ul>${s.funcionalidades.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    <p><b>Dados científicos:</b></p><ul>${s.dados.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    <p><b>Tecnologias:</b> ${esc(s.tecnologias)}</p>
    <p><b>Inteligência artificial:</b> ${esc(s.ia)}</p>
    <p><b>Interface:</b> ${esc(s.interface)}</p>
  </details>
  <details><summary>Diferencial, viabilidade e evolução</summary>
    <p><b>Diferencial:</b> ${esc(s.diferencial)}</p>
    <p><b>Viabilidade:</b> ${esc(s.viabilidade)}</p>
    <p><b>Dificuldades:</b> ${esc(s.dificuldades)}</p>
    <p><b>Demonstração:</b> ${esc(s.demo)}</p>
    <p><b>Evolução futura:</b> ${esc(s.futuro)}</p>
  </details>
  ${s.pagina ? `<p><a class="botao pequeno" href="${s.pagina}">Abrir protótipo</a></p>` : ''}
</article>`).join('');
tabela();
