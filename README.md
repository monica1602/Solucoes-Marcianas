# Soluções Marcianas

Protótipo para o desafio **NASA Space Apps Challenge 2026 – Guia Interplanetário de Sobrevivência: Mapa Marciano**. Um mapa multicamadas da cratera **Jezero**, construído com dados públicos da NASA e do USGS, para planejar caminhadas de astronautas: comparar rotas, priorizar alvos científicos e verificar a margem de retorno.

> **Protótipo demonstrativo, não sistema operacional.** Rotas e riscos são estimativas com hipóteses explícitas sobre um DTM de 20 m, que não mostra rochas e crateras pequenas. Clima e radiação são registros **históricos** da cratera Gale (Curiosity); recursos do traje são **simulados**.

## Páginas

| Página | Conteúdo |
|---|---|
| `index.html` | Visão geral e análise do problema |
| `marspath.html` | **MarsPath AI** – rota mais curta, de menor risco e científica, retorno, modos planejamento/exploração/emergência |
| `explorer.html` | **MarsScience Explorer** – 19 locais de amostragem do Perseverance e roteiro científico |
| `marssafe.html` | **MarsSafe** – painel go/no-go com clima REMS, dose RAD e cenários de O₂/energia |
| `solucoes.html` | 10 propostas e matriz de avaliação com pesos ajustáveis |
| `dados.html` | Fontes de dados, integração das camadas e comparação de 5 regiões |
| `metodo.html` | Modelo de risco, algoritmos, validação, MVP e plano de 48 h |
| `apresentacao.html` | Caminhada simulada, pitch de 3 minutos e recomendação final |

## Executar

```bash
python3 -m http.server 8000      # abrir http://localhost:8000
npm test                         # testes do motor de rotas (Node 18+)
pip install -r requirements.txt
streamlit run app.py             # versão Streamlit do MarsPath AI
```

O site é estático (HTML/CSS/JS + Plotly via CDN); o cálculo de rotas roda no navegador.

## Regenerar os dados

```bash
pip install -r requirements.txt
python3 analise/coletar.py     # baixa DTM, ortomosaico, waypoints, trajeto, amostras e clima (cache em dados/cache/)
python3 analise/preparar.py    # gera js/terreno.js, js/ciencia.js, js/clima.js e img/jezero_ctx.jpg
python3 analise/rotas.py       # referência NetworkX usada pelos testes
```

Parâmetros do modelo (velocidade, limite de inclinação, pesos de risco) ficam em `analise/modelo_rotas.py`.

## Dados

| Dado | Fonte | Natureza |
|---|---|---|
| DTM CTX 20 m e ortomosaico CTX 6 m de Jezero | [USGS Astrogeology / Mars 2020 TRN](https://astrogeology.usgs.gov/) | Real |
| Waypoints e trajeto do Perseverance | [NASA MMGIS](https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_traverse.json) | Real |
| Amostras do Perseverance | [NASA Science](https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/) | Real |
| Temperatura e pressão (Gale) | [REMS/Curiosity](https://mars.nasa.gov/rss/api/?feed=weather&category=msl&feedtype=json) | Histórico |
| Dose de radiação na superfície | [RAD, Hassler et al. 2014](https://doi.org/10.1126/science.1244797) | Histórico |
| Inclinação, rugosidade, risco | Derivados do DTM | Derivado |
| Velocidade, consumo de O₂/energia, valor científico | Hipóteses do protótipo | Simulado |

## Método (resumo)

- Grade de 682 × 311 células de 20 m, vizinhança de 8; células com inclinação > 25° bloqueadas.
- Risco = 0,6·(θ/25°)² + 0,4·(TRI/5 m), limitado a 1.
- Velocidade: função de Tobler com máximo de 3 km/h.
- A* para rota curta (distância 3D) e de menor risco (tempo·(1+6·risco)); Dijkstra e inserção gulosa para a rota científica; Dijkstra reverso para o retorno de emergência.
- O motor JavaScript é testado contra a mesma busca em NetworkX.
