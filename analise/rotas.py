"""Rotas de referência calculadas com NetworkX (A*) sobre a mesma grade do site.

Lê a elevação de js/terreno.js (mesmos dados do navegador), monta um grafo
dirigido de 8 vizinhos numa janela ao redor do cenário de demonstração e calcula:
  1. rota mais curta (custo = distância 3D);
  2. rota de menor risco estimado (custo = tempo × (1 + α·risco));
  3. caminho de retorno (menor risco, destino → base).
O resultado vai para tests/referencia_rotas.json e é comparado com o motor
JavaScript em tests/rotas.test.mjs.

Uso: python3 analise/rotas.py
"""
import base64
import json
import math
import re
import sys
from pathlib import Path

import networkx as nx
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from modelo_rotas import (PARAMETROS, VIZINHOS, custos_aresta, inclinacao_graus,  # noqa: E402
                          risco_celula, rugosidade_tri)

RAIZ = Path(__file__).resolve().parent.parent


def carregar_grade():
    texto = (RAIZ / "js" / "terreno.js").read_text(encoding="utf-8")
    grade = json.loads(re.search(r"export const GRADE = (\{.*?\});", texto).group(1))
    b64 = re.search(r"ELEVACAO_DM_B64 = '([^']+)'", texto).group(1)
    elev = np.frombuffer(base64.b64decode(b64), dtype="<i2").astype(np.float64).reshape(
        grade["altura"], grade["largura"]) / 10
    return grade, elev


def carregar_pontos():
    texto = (RAIZ / "js" / "ciencia.js").read_text(encoding="utf-8")
    base = json.loads(re.search(r"export const BASE = (\{.*?\});\n", texto).group(1))
    pontos = json.loads(re.search(r"export const PONTOS = (\[.*?\]);\n", texto).group(1))
    return base, pontos


def celula(grade, lon, lat):
    res = grade["resolucao_m"]
    c = math.floor((lon * grade["m_por_grau"] - grade["x0_m"]) / res)
    r = math.floor((grade["y0_m"] - lat * grade["m_por_grau"]) / res)
    return min(max(r, 0), grade["altura"] - 1), min(max(c, 0), grade["largura"] - 1)


def montar_grafo(elev, incl, risco, lim, res):
    r0, r1, c0, c1 = lim
    bloq = incl > PARAMETROS["inclinacao_max_graus"]
    g = nx.DiGraph()
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            for dr, dc in VIZINHOS:
                rv, cv = r + dr, c + dc
                if not (r0 <= rv <= r1 and c0 <= cv <= c1) or bloq[rv, cv]:
                    continue
                dh = res * math.sqrt(2) if dr and dc else res
                dist, tempo, custo = custos_aresta(elev[r, c], elev[rv, cv], dh, risco[rv, cv])
                g.add_edge((r, c), (rv, cv), curta=dist, tempo=tempo, segura=custo)
    return g


def main():
    grade, elev = carregar_grade()
    res = grade["resolucao_m"]
    incl = inclinacao_graus(elev, res)
    tri = rugosidade_tri(elev)
    risco = risco_celula(incl, tri)
    base, pontos = carregar_pontos()
    destino_p = next(p for p in pontos if p["id"] == "wildcat-ridge")
    origem = celula(grade, base["lon"], base["lat"])
    destino = celula(grade, destino_p["lon"], destino_p["lat"])
    margem = 40
    lim = (max(0, min(origem[0], destino[0]) - margem), min(grade["altura"] - 1, max(origem[0], destino[0]) + margem),
           max(0, min(origem[1], destino[1]) - margem), min(grade["largura"] - 1, max(origem[1], destino[1]) + margem))
    g = montar_grafo(elev, incl, risco, lim, res)
    vmax = PARAMETROS["velocidade_max_kmh"] / 3.6

    def h_dist(a, b):
        return math.hypot(a[0] - b[0], a[1] - b[1]) * res

    resultados = {}
    for nome, (a, b, peso, heur) in {
        "curta": (origem, destino, "curta", h_dist),
        "segura": (origem, destino, "segura", lambda u, v: h_dist(u, v) / vmax),
        "retorno": (destino, origem, "segura", lambda u, v: h_dist(u, v) / vmax),
    }.items():
        cam = nx.astar_path(g, a, b, heuristic=heur, weight=peso)
        arestas = list(zip(cam[:-1], cam[1:]))
        resultados[nome] = {
            "custo": sum(g[u][v][peso] for u, v in arestas),
            "distancia_m": sum(g[u][v]["curta"] for u, v in arestas),
            "tempo_s": sum(g[u][v]["tempo"] for u, v in arestas),
            "celulas": len(cam),
        }
        print(f"{nome:8s} {resultados[nome]['distancia_m'] / 1000:.2f} km  {resultados[nome]['tempo_s'] / 60:.0f} min")
    saida = {
        "cenario": "Base (pouso Octavia E. Butler) → Wildcat Ridge",
        "origem": {"linha": origem[0], "coluna": origem[1]},
        "destino": {"linha": destino[0], "coluna": destino[1]},
        "limites": {"r0": lim[0], "r1": lim[1], "c0": lim[2], "c1": lim[3]},
        "networkx": nx.__version__,
        "rotas": resultados,
    }
    (RAIZ / "tests" / "referencia_rotas.json").write_text(json.dumps(saida, indent=2, ensure_ascii=False) + "\n",
                                                           encoding="utf-8")


if __name__ == "__main__":
    main()
