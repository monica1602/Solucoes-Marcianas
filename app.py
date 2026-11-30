"""MarsPath AI – versão Streamlit do planejador de rotas (usa os mesmos dados e parâmetros do site).

Execute:  streamlit run app.py
"""
import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra

from analise.modelo_rotas import PARAMETROS, VIZINHOS, custos_aresta, inclinacao_graus, risco_celula, rugosidade_tri
from analise.rotas import carregar_grade, carregar_pontos, celula

PESOS = ("curta", "tempo", "segura")


@st.cache_resource
def carregar():
    """Grafo de toda a grade (8 vizinhos, destino bloqueado acima do limite) em matrizes esparsas."""
    g, elev = carregar_grade()
    h, w, res = g["altura"], g["largura"], g["resolucao_m"]
    incl = inclinacao_graus(elev, res)
    risco = risco_celula(incl, rugosidade_tri(elev))
    bloq = incl > PARAMETROS["inclinacao_max_graus"]
    custos = np.vectorize(custos_aresta, otypes=[float, float, float])
    lin, col = np.indices((h, w))
    origens, destinos, valores = [], [], {k: [] for k in PESOS}
    for dr, dc in VIZINHOS:
        rv, cv = lin + dr, col + dc
        ok = (rv >= 0) & (rv < h) & (cv >= 0) & (cv < w)
        ok[ok] = ~bloq[rv[ok], cv[ok]]
        a, b = (lin[ok], col[ok]), (rv[ok], cv[ok])
        dh = res * (np.sqrt(2) if dr and dc else 1.0)
        for k, v in zip(PESOS, custos(elev[a], elev[b], dh, risco[b])):
            valores[k].append(v)
        origens.append(a[0] * w + a[1])
        destinos.append(b[0] * w + b[1])
    o, d = np.concatenate(origens), np.concatenate(destinos)
    G = {k: csr_matrix((np.concatenate(v), (o, d)), shape=(h * w, h * w)) for k, v in valores.items()}
    base, pontos = carregar_pontos()
    return g, elev, incl, risco, G, base, pontos


def rota(G, peso, a, b, w):
    _, pred = dijkstra(G[peso], indices=a[0] * w + a[1], return_predecessors=True)
    alvo = b[0] * w + b[1]
    if pred[alvo] < 0:
        return None
    caminho = [alvo]
    while caminho[-1] != a[0] * w + a[1]:
        caminho.append(pred[caminho[-1]])
    return [divmod(int(i), w) for i in reversed(caminho)]


def resumo(G, caminho, risco, w):
    idx = [r * w + c for r, c in caminho]
    arestas = list(zip(idx, idx[1:]))
    dist = sum(G["curta"][a, b] for a, b in arestas)
    return {
        "distância (km)": round(dist / 1000, 2),
        "tempo (h)": round(sum(G["tempo"][a, b] for a, b in arestas) / 3600, 2),
        "risco médio": round(sum(risco.flat[b] * G["curta"][a, b] for a, b in arestas) / max(dist, 1), 3),
        "risco máx.": round(max(risco[c] for c in caminho), 3),
    }


st.set_page_config(page_title="MarsPath AI", layout="wide")
st.title("MarsPath AI – rotas na cratera Jezero")
st.caption("DTM CTX 20 m (USGS). Rotas experimentais com hipóteses explícitas; não são trajetos certificados para astronautas.")
g, elev, incl, risco, G, base, pontos = carregar()
w = g["largura"]

nomes = {p["nome"]: p for p in pontos}
destino_nome = st.sidebar.selectbox("Destino", list(nomes), index=list(nomes).index("Wildcat Ridge") if "Wildcat Ridge" in nomes else 0)
camada = st.sidebar.radio("Camada", ["Risco", "Inclinação (°)", "Elevação (m)"])
origem = celula(g, base["lon"], base["lat"])
destino = celula(g, nomes[destino_nome]["lon"], nomes[destino_nome]["lat"])

rotas = {
    "Mais curta": rota(G, "curta", origem, destino, w),
    "Menor risco": rota(G, "segura", origem, destino, w),
    "Retorno": rota(G, "segura", destino, origem, w),
}
if any(v is None for v in rotas.values()):
    st.error("Não há caminho transitável com os limites atuais.")
    st.stop()
st.dataframe(pd.DataFrame({k: resumo(G, v, risco, w) for k, v in rotas.items()}).T, width="stretch")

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
    d = np.concatenate([[0], np.cumsum([G["curta"][a[0] * w + a[1], b[0] * w + b[1]] for a, b in zip(cam, cam[1:])])]) / 1000
    perfil.add_trace(go.Scatter(x=d, y=[elev[c] for c in cam], name=nome, line={"color": cores[nome]}))
perfil.update_layout(height=280, xaxis_title="km", yaxis_title="elevação (m)", margin={"t": 20})
st.plotly_chart(perfil, width="stretch")
st.info("Limitações: obstáculos menores que ~40–60 m não aparecem no DTM; velocidade e pesos de risco são hipóteses do protótipo (analise/modelo_rotas.py).")
