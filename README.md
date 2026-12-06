# Soluções Marcianas

**Site publicado:** https://monica1602.github.io/Solucoes-Marcianas/

Protótipo para o desafio **NASA Space Apps Challenge 2026 – Guia Interplanetário de Sobrevivência: Mapa Marciano** ([página do desafio](https://www.spaceappschallenge.org/2026/challenges/interplanetary-survival-guide-martian-map/)).

O site é um mapa multicamadas da cratera **Jezero**, montado com dados públicos da NASA e do USGS, para ajudar a planejar caminhadas de astronautas (atividades extraveiculares, EVA). Com ele é possível:

- comparar rotas entre dois pontos;
- priorizar alvos científicos;
- conferir se sobra tempo e recurso para voltar à base.

> **Protótipo demonstrativo, não sistema operacional.**
> - As rotas e os riscos são estimativas com hipóteses explícitas.
> - O modelo de elevação (DTM) tem 20 m de resolução e não mostra rochas, fendas nem crateras pequenas.
> - Clima e radiação são registros **históricos** da cratera Gale (rover Curiosity), não previsões para Jezero.
> - Oxigênio, energia do traje e valor científico são **simulados**.
>
> Nenhuma rota é certificada para uso por astronautas.

---

## Sumário

1. [Proposta](#proposta)
2. [Páginas do site](#páginas-do-site)
3. [Como executar](#como-executar)
4. [Estrutura do repositório](#estrutura-do-repositório)
5. [Dados](#dados)
6. [Pipeline de dados](#pipeline-de-dados)
7. [Modelo de rotas](#modelo-de-rotas)
8. [MarsScience Explorer](#marsscience-explorer)
9. [MarsSafe: recomendação go/no-go](#marssafe-recomendação-gono-go)
10. [Versão Streamlit](#versão-streamlit)
11. [Testes e validação](#testes-e-validação)
12. [Limitações](#limitações)
13. [Publicação](#publicação)
14. [Apresentação em slides](#apresentação-em-slides)

---

## Proposta

O núcleo do projeto é o **MarsPath AI**. Ele recebe uma partida e um destino em Jezero e calcula três alternativas:

- a rota **mais curta**;
- a de **menor risco estimado**;
- a de **maior valor científico** dentro de um orçamento de tempo.

Para cada alternativa, o MarsPath calcula também o **caminho de volta à base** e explica as vantagens e os riscos.

Dois módulos completam o planejamento:

- **MarsScience Explorer:** escolhe locais de coleta de amostras e monta um roteiro que cabe no tempo disponível.
- **MarsSafe:** junta o risco do terreno, o clima histórico, a radiação e cenários simulados de recursos do traje em uma recomendação go/no-go.

A página `solucoes.html` reúne as 10 propostas avaliadas e a matriz de decisão que levou a essa escolha. Os pesos da matriz são ajustáveis.

## Páginas do site

| Página | O que faz |
|---|---|
| [`index.html`](https://monica1602.github.io/Solucoes-Marcianas/) | Visão geral, análise do problema e acesso aos três módulos |
| [`marspath.html`](https://monica1602.github.io/Solucoes-Marcianas/marspath.html) | **MarsPath AI**: veja abaixo |
| [`explorer.html`](https://monica1602.github.io/Solucoes-Marcianas/explorer.html) | **MarsScience Explorer**: 20 locais de amostragem do Perseverance, filtros por tipo de rocha e zona, ficha de cada local e roteiro dentro do orçamento |
| [`marssafe.html`](https://monica1602.github.io/Solucoes-Marcianas/marssafe.html) | **MarsSafe**: importa a última rota do MarsPath e calcula recursos, dose, checklist e recomendação |
| [`solucoes.html`](https://monica1602.github.io/Solucoes-Marcianas/solucoes.html) | 10 propostas e matriz de avaliação com 10 critérios de pesos ajustáveis |
| [`dados.html`](https://monica1602.github.io/Solucoes-Marcianas/dados.html) | Fontes, natureza de cada camada (real, histórica, derivada ou simulada) e comparação de 5 regiões candidatas |
| [`metodo.html`](https://monica1602.github.io/Solucoes-Marcianas/metodo.html) | Arquitetura, modelo de risco, algoritmos, validação, MVP e cronograma de 48 h |
| [`apresentacao.html`](https://monica1602.github.io/Solucoes-Marcianas/apresentacao.html) | Caminhada simulada passo a passo, roteiro de pitch de 3 minutos e recomendação final |

### MarsPath AI em detalhe

- **Partida e destino:** escolha na lista ou clique no mapa ("Clique = partida" ou "Clique = destino"). A volta sempre termina na base hipotética, no local de pouso Octavia E. Butler.
- **Orçamento e paradas:** o orçamento de tempo cobre ida, paradas e volta. Também dá para limitar o número de paradas científicas. Se nem a ida e volta direta couber no orçamento, a rota científica aparece como "Sem solução no orçamento".
- **Camadas:** só a imagem CTX, ou ela sobreposta por elevação, inclinação, rugosidade (TRI), risco estimado ou tempo de retorno à base. Também dá para mostrar o trajeto real do Perseverance e os locais de amostra. O mapa tem controle de opacidade, zoom e arraste.
- **Tabela comparativa:** distância, tempo, subida, risco médio e máximo, inclinação máxima e tempo total da EVA, com o perfil de elevação de cada rota em Plotly.
- **Modos:**
  - **Planejamento:** compara as rotas.
  - **Exploração:** percorre a rota escolhida com um controle de progresso e mostra o tempo de retorno a partir de cada ponto e as paradas já feitas.
  - **Emergência:** ao clicar em qualquer ponto, mostra o caminho de volta mais seguro até a base e o déficit ou a sobra de O₂ simulado.

## Como executar

O site é estático (HTML, CSS e JavaScript, com Plotly via CDN). Todo o cálculo de rotas roda no navegador, sem servidor de aplicação.

```bash
git clone https://github.com/monica1602/Solucoes-Marcianas.git
cd Solucoes-Marcianas

# Site
python3 -m http.server 8000        # abrir http://localhost:8000

# Testes do motor de rotas (Node 18+)
npm test

# Versão Streamlit (Python 3.10+)
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

Abrir os arquivos HTML direto do disco (`file://`) não funciona, porque os navegadores bloqueiam módulos ES carregados assim. Use um servidor local como o do exemplo.

## Estrutura do repositório

```
├── index.html, marspath.html, explorer.html, marssafe.html,
│   solucoes.html, dados.html, metodo.html, apresentacao.html
├── css/estilo.css
├── js/
│   ├── motor.js              # motor de rotas (A*, Dijkstra, rota científica, estatísticas)
│   ├── mapa.js               # mapa em canvas com camadas, zoom e arraste (sem tiles externos)
│   ├── comum.js              # utilidades, tema Plotly, células da base e dos pontos
│   ├── layout.js             # cabeçalho e rodapé comuns
│   ├── conteudo.js           # textos das 10 propostas e matriz de avaliação
│   ├── pagina-*.js           # lógica de cada página
│   ├── terreno.js            # GERADO: grade de elevação 682×311 (20 m) + parâmetros
│   ├── ciencia.js            # GERADO: base, locais de amostra, trajeto do Perseverance
│   └── clima.js              # GERADO: médias mensais REMS
├── img/jezero_ctx.jpg        # GERADO: recorte do ortomosaico CTX
├── analise/
│   ├── coletar.py            # baixa os dados brutos para dados/cache/
│   ├── preparar.py           # gera js/*.js, img/ e dados/processados/
│   ├── modelo_rotas.py       # parâmetros e funções do modelo (fonte única)
│   └── rotas.py              # referência NetworkX usada pelos testes
├── dados/processados/        # CSVs de amostras e clima mensal
├── tests/                    # testes Node + referência NetworkX
├── app.py                    # versão Streamlit
├── requirements.txt
└── package.json
```

## Dados

| Dado | Fonte | Natureza | Uso |
|---|---|---|---|
| DTM CTX 20 m de Jezero | [USGS Astrogeology / Mars 2020 TRN](https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/mars2020_trn/CTX/JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif) | Real | Elevação, inclinação, rugosidade, custo das rotas |
| Ortomosaico CTX 6 m | [USGS Astrogeology / Mars 2020 TRN](https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/mars2020_trn/CTX/JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif) | Real | Imagem de fundo do mapa |
| Waypoints do Perseverance | [NASA MMGIS](https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json) | Real | Coordenadas dos locais de amostra e da base |
| Trajeto do Perseverance (559 segmentos, cerca de 45 km) | [NASA MMGIS](https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_traverse.json) | Real | Camada de referência no mapa |
| Lista de amostras do Perseverance | [NASA Science](https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/) | Real | Nome, número, sol e tipo de rocha (20 locais na área do DTM) |
| Temperatura e pressão (cerca de 4.700 sols, 2012–2026) | [REMS / Curiosity](https://mars.nasa.gov/rss/api/?feed=weather&category=msl&feedtype=json) | Histórico, cratera **Gale** | Médias por mês marciano no MarsSafe |
| Dose de radiação na superfície (0,64 mSv/sol) | [RAD, Hassler et al. 2014](https://doi.org/10.1126/science.1244797) | Histórico, cratera **Gale** | Dose proporcional à duração da EVA |
| Inclinação, rugosidade (TRI), risco | Calculados do DTM | Derivado | Mapa de risco e custo das rotas |
| Velocidade de caminhada, consumo de O₂ e energia, valor científico (1 a 5), tempo de parada | Hipóteses da equipe | Simulado | Tempos, recursos e prioridade das paradas |

Todos os dados usam a projeção equiretangular da esfera Mars 2000 (raio de 3.396.190 m). A grade cobre cerca de 13,6 km × 6,2 km, com elevação entre −2.621 m e −1.650 m.

Outras fontes úteis para expandir o projeto: [NASA Mars Trek](https://trek.nasa.gov/mars/), [HiRISE](https://www.uahirise.org/), [NASA PDS](https://pds.nasa.gov/) e [NASA Open Data](https://data.nasa.gov/).

## Pipeline de dados

Os arquivos gerados já estão no repositório, então não é preciso rodar o pipeline para usar o site. Para regenerar:

```bash
pip install -r requirements.txt
python3 analise/coletar.py     # baixa DTM, ortomosaico, waypoints, trajeto, amostras e clima (cache em dados/cache/, ignorado pelo git)
python3 analise/preparar.py    # gera js/terreno.js, js/ciencia.js, js/clima.js, img/jezero_ctx.jpg e dados/processados/*.csv
python3 analise/rotas.py       # recalcula tests/referencia_rotas.json com NetworkX
npm test
```

Nenhuma fonte exige chave de API. Os parâmetros do modelo ficam em `analise/modelo_rotas.py`. O `preparar.py` exporta esses parâmetros para `js/terreno.js`, e assim o site, o Streamlit e a referência usam os mesmos valores.

## Modelo de rotas

O terreno é uma grade de células de 20 m. Cada célula se liga às 8 vizinhas.

**Risco da célula** (0 a 1), em que θ é a inclinação e TRI é o índice de rugosidade do terreno:

```
risco = 0,6 · min(θ / 25°, 1)²  +  0,4 · min(TRI / 5 m, 1)
células com θ > 25° são bloqueadas
```

**Velocidade** (função de Tobler escalada para traje, com máximo de 3 km/h em declive de −5%):

```
v = 3 km/h · exp(−3,5 · |declive + 0,05|)
```

**Custos e algoritmos:**

| Rota | Algoritmo | Custo minimizado |
|---|---|---|
| Mais curta | A* | Distância 3D |
| Menor risco estimado | A* | `tempo · (1 + 6 · risco)` |
| Retorno à base | A* | Mesmo custo da rota de menor risco, do destino até a base |
| Maior valor científico | Dijkstra entre pontos + inserção gulosa | Insere a parada com melhor razão valor/tempo extra enquanto ida, paradas e volta couberem no orçamento |
| Emergência | Dijkstra reverso a partir da base | Tempo de retorno seguro de qualquer célula |

Cada parada científica dura 20 minutos. O resultado da rota científica traz as paradas (`paradas`), a posição de cada uma no caminho (`indices_paradas`) e o tempo total da EVA. A posição das paradas permite que o modo Exploração conte só as paradas já feitas.

| Parâmetro | Valor | Significado |
|---|---|---|
| `resolucao_m` | 20 | Tamanho da célula |
| `velocidade_max_kmh` | 3,0 | Velocidade máxima com traje (metade da de Tobler) |
| `inclinacao_max_graus` | 25 | Limite de inclinação transitável |
| `rugosidade_ref_m` | 5,0 | TRI em que o risco de rugosidade satura |
| `peso_inclinacao` / `peso_rugosidade` | 0,6 / 0,4 | Pesos do índice de risco |
| `alfa_risco` | 6,0 | Penalidade de risco na rota de menor risco |
| `parada_min` | 20 | Duração de cada parada científica |

Todos são hipóteses do protótipo, não requisitos da NASA.

## MarsScience Explorer

- **Locais:** são os 20 locais de amostragem do Perseverance que ficam dentro da área do DTM, com amostras, sol da coleta, tipo de rocha (como informado pela NASA) e nota científica.
- **Valor científico** (hipótese da equipe, de 1 a 5):

  | Tipo de rocha | Valor |
  |---|---|
  | Sedimentar, carbonato cimentado por sílica, serpentinito | 5 |
  | Ígnea, ígnea/impactito | 4 |
  | Regolito misto, tipo não informado | 3 |
  | Atmosfera | 1 |

- **Roteiro:** os filtros e as marcações definem quais locais podem entrar. O roteiro usa a mesma inserção gulosa do MarsPath e lista os locais que ficaram fora do orçamento.

## MarsSafe: recomendação go/no-go

O MarsSafe usa a rota da base até o destino calculada pelo motor (ou a última rota salva no MarsPath). Ele calcula o consumo **simulado** de recursos do traje:

```
fator do trecho = 1 + 0,8 · risco médio + 0,04 · min(inclinação média de subida em graus, 20)
O₂ (h)      = ida · fator_ida + paradas · 0,9 + volta · fator_volta
energia (h) = (ida · fator_ida + paradas · 1,0 + volta · fator_volta) · (1 + aquecimento + poeira)
```

- **Aquecimento:** até +25% quando a mínima média do mês fica abaixo de −60 °C.
- **Poeira:** +10% em tempestade regional.
- **Capacidades:** a capacidade de O₂, a de bateria e a reserva mínima são controles da página.

O checklist tem 8 critérios:

1. risco médio da ida;
2. pior trecho;
3. reserva de O₂;
4. reserva de energia;
5. temperatura mínima do mês;
6. poeira;
7. dose de radiação (0,64 mSv/sol × duração);
8. duração total.

A recomendação segue estas regras:

| Situação | Recomendação |
|---|---|
| Algum critério reprovado | **NÃO SAIR** |
| Algum critério em atenção | **SAIR COM RESTRIÇÕES** |
| Todos aprovados | **SAIR** |

O gráfico de recursos mostra a reserva ao longo de ida, paradas e volta, inclusive valores negativos quando o recurso acaba antes do fim.

## Versão Streamlit

`app.py` reproduz o MarsPath AI em Streamlit:

- monta uma única vez um grafo esparso da grade inteira (`scipy.sparse`), guardado em cache;
- calcula as rotas curta, segura e de retorno com Dijkstra;
- tem barra lateral para escolher o destino e a camada (risco, inclinação ou elevação), com mapa e perfis em Plotly.

As distâncias e os riscos são iguais aos do site. Por exemplo, para Wildcat Ridge: rota curta de 3,00 km, segura de 3,11 km e retorno de 3,11 km.

## Testes e validação

`npm test` roda 12 testes do motor (`tests/rotas.test.mjs`):

- consistência da grade e das coordenadas;
- máximo da função de Tobler em declive de −5%;
- rotas curta, segura e de retorno iguais às da referência NetworkX (3 testes);
- a rota de menor risco tem risco médio menor que a mais curta, e a mais curta tem a menor distância;
- a rota científica respeita o orçamento e o limite de paradas;
- a rota científica é nula quando nem a ida e volta direta cabe no orçamento;
- o retorno termina na base mesmo com partida diferente;
- as posições das paradas seguem a ordem de visita;
- o mapa de emergência (Dijkstra reverso) concorda com o A* de menor risco;
- os níveis de risco cobrem todo o intervalo.

A referência das rotas fica em `tests/referencia_rotas.json`, calculada de forma independente com NetworkX (`analise/rotas.py`).

## Limitações

- **Escala do DTM:** com 20 m, o modelo não vê rochas, fendas, dunas pequenas nem crateras com menos de algumas dezenas de metros. Antes de qualquer EVA real, os trechos críticos precisam ser inspecionados com HiRISE (cerca de 25 cm/pixel) ou câmeras locais.
- **Risco:** o índice é heurístico e não foi calibrado com dados de quedas ou travessias reais.
- **Clima e radiação:** vêm da cratera Gale e são médias históricas. Não são condições atuais nem previsões para Jezero.
- **Recursos do traje:** os consumos são cenários simulados, não especificações de trajes reais.
- **Valor científico:** é uma hipótese da equipe para priorizar paradas.
- **Base:** é hipotética. Usa o local de pouso do Perseverance (Octavia E. Butler) apenas como referência.

## Publicação

O site é publicado pelo **GitHub Pages** a partir da branch `main` (raiz do repositório). Cada merge na `main` atualiza https://monica1602.github.io/Solucoes-Marcianas/ automaticamente. A versão Streamlit não é publicada pelo Pages: rode localmente ou em um serviço como o Streamlit Community Cloud.

## Apresentação em slides

Apresentação de 17 slides que explica o site, com fotos reais da NASA (Jezero, Perseverance e amostras) e capturas do site publicado:

- [Solucoes-Marcianas-apresentacao.pdf](slides/Solucoes-Marcianas-apresentacao.pdf): para ver direto no GitHub;
- [Solucoes-Marcianas-apresentacao.pptx](slides/Solucoes-Marcianas-apresentacao.pptx): para editar e apresentar (inclui notas do apresentador).

Os créditos de cada imagem estão no próprio slide e no slide final.
