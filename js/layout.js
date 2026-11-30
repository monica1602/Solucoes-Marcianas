const PAGINAS = [
  ['index.html', 'Início'],
  ['marspath.html', 'MarsPath AI'],
  ['explorer.html', 'MarsScience Explorer'],
  ['marssafe.html', 'MarsSafe'],
  ['solucoes.html', '10 soluções'],
  ['dados.html', 'Dados e regiões'],
  ['metodo.html', 'Método'],
  ['apresentacao.html', 'Apresentação'],
];

const atual = location.pathname.split('/').pop() || 'index.html';
const pular = document.createElement('a');
pular.className = 'pular';
pular.href = '#conteudo';
pular.textContent = 'Pular para o conteúdo';
const topo = document.createElement('header');
topo.className = 'topo';
topo.innerHTML = `<div class="barra"><a class="marca" href="index.html">Soluções <span>Marcianas</span></a><nav aria-label="Páginas">${PAGINAS.map(
  ([href, nome]) => `<a href="${href}"${href === atual ? ' class="ativo" aria-current="page"' : ''}>${nome}</a>`
).join('')}</nav></div>`;
document.body.prepend(pular, topo);
document.querySelector('main')?.setAttribute('id', 'conteudo');

const rodape = document.createElement('footer');
rodape.innerHTML = 'Soluções Marcianas – protótipo para o desafio “Guia Interplanetário de Sobrevivência: Mapa Marciano” do NASA Space Apps Challenge 2026. Rotas, riscos e recursos são <b>estimativas experimentais</b> com hipóteses explícitas, não trajetos certificados para uso por astronautas nem avaliações oficiais da NASA. · <a href="https://github.com/monica1602/Solucoes-Marcianas" target="_blank" rel="noopener">Código no GitHub</a>';
document.body.append(rodape);
