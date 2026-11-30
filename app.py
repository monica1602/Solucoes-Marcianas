"""MarsPath AI – versão Streamlit do planejador de rotas (usa os mesmos dados e parâmetros do site).

Execute:  streamlit run app.py
"""
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import networkx as nx
import streamlit as st

from analise.modelo_rotas import inclinacao_graus, risco_celula, rugosidade_tri
from analise.rotas import carregar_grade, carregar_pontos, celula, montar_grafo

MARGEM = 60


@st.cache_resource
def carregar():
    g, elev = carregar_grade()
    incl = inclinacao_graus(elev, g["resolucao_m"])
    risco = risco_celula(incl, rugosidade_tri(elev))
    base, pontos = carregar_pontos()
    return g, elev, incl, risco, base, pontos


@st.cache_resource
def grafo(origem, destino):
    g, elev, incl, risco, _, _ = carregar()
    lim = (max(0, min(origem[0], destino[0]) - MARGEM), min(g["altura"] - 1, max(origem[0], destino[0]) + MARGEM),
           max(0, min(origem[1], destino[1]) - MARGEM), min(g["largura"] - 1, max(origem[1], destino[1]) + MARGEM))
    return montar_grafo(elev, incl, risco, lim, g["resolucao_m"])


def resumo(G, caminho, risco):
    arestas = list(zip(caminho, caminho[1:]))
    dist = sum(G[a][b]["curta"] for a, b in arestas)
    return {
        "distância (km)": round(dist / 1000, 2),
        "tempo (h)": round(sum(G[a][b]["tempo"] for a, b in arestas) / 3600, 2),
        "risco médio": round(sum(risco[b] * G[a][b]["curta"] for a, b in arestas) / max(dist, 1), 3),
        "risco máx.": round(max(risco[c] for c in caminho), 3),
    }


st.set_page_config(page_title="MarsPath AI", layout="wide")
st.title("MarsPath AI – rotas na cratera Jezero")
st.caption("DTM CTX 20 m (USGS). Rotas experimentais com hipóteses explícitas; não são trajetos certificados para astronautas.")
g, elev, incl, risco, base, pontos = carregar()

nomes = {p["nome"]: p for p in pontos}
destino_nome = st.sidebar.selectbox("Destino", list(nomes), index=list(nomes).index("Wildcat Ridge") if "Wildcat Ridge" in nomes else 0)
camada = st.sidebar.radio("Camada", ["Risco", "Inclinação (°)", "Elevação (m)"])
origem = celula(g, base["lon"], base["lat"])
destino = celula(g, nomes[destino_nome]["lon"], nomes[destino_nome]["lat"])
G = grafo(origem, destino)

h_dist = lambda a, b: g["resolucao_m"] * ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5  # noqa: E731
rotas = {
    "Mais curta": nx.astar_path(G, origem, destino, heuristic=h_dist, weight="curta"),
    "Menor risco": nx.astar_path(G, origem, destino, weight="segura"),
}
rotas["Retorno"] = nx.astar_path(G, destino, origem, weight="segura")
st.dataframe(pd.DataFrame({k: resumo(G, v, risco) for k, v in rotas.items()}).T, width="stretch")

z = {"Risco": risco, "Inclinação (°)": incl, "Elevação (m)": elev}[camada]
fig = go.Figure(go.Heatmap(z=z, colorscale="Turbo" if camada != "Risco" else "YlOrRd", colorbar={"title": camada}))
cores = {"Mais curta": "#60a5fa", "Menor risco": "#4ade80", "Retorno": "#e879f9"}
for nome, cam in rotas.items():
    fig.add_trace(go.Scatter(x=[c for _, c in cam], y=[r for r, _ in cam], mode="lines", name=nome, line={"color": cores[nome], "width": 3}))
for p in pontos:
    r, c = celula(g, p["lon"], p["lat"])
    fig.add_trace(go.Scatter(x=[c], y=[r], mode="markers", marker={"color": "#fde68a", "size": 7}, name=p["nome"], showlegend=False, hovertext=p["nome"]))
fig.update_yaxes(autorange="reversed", scaleanchor="x", title="linha (20 m)")
fig.update_xaxes(title="coluna (20 m)")
fig.update_layout(height=520, margin={"l": 10, "r": 10, "t": 10, "b": 10})
st.plotly_chart(fig, width="stretch")

perfil = go.Figure()
for nome in ("Mais curta", "Menor risco"):
    cam = rotas[nome]
    d = np.concatenate([[0], np.cumsum([G[a][b]["curta"] for a, b in zip(cam, cam[1:])])]) / 1000
    perfil.add_trace(go.Scatter(x=d, y=[elev[c] for c in cam], name=nome, line={"color": cores[nome]}))
perfil.update_layout(height=280, xaxis_title="km", yaxis_title="elevação (m)", margin={"t": 20})
st.plotly_chart(perfil, width="stretch")
st.info("Limitações: obstáculos menores que ~40–60 m não aparecem no DTM; velocidade e pesos de risco são hipóteses do protótipo (analise/modelo_rotas.py).")
