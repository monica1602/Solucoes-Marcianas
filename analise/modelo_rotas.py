"""Modelo de custo do MarsPath AI (fonte única dos parâmetros).

Os mesmos parâmetros são exportados para js/terreno.js e usados pelo motor
JavaScript (js/motor.js). tests/rotas.test.mjs compara as rotas calculadas em
JavaScript com as calculadas aqui com NetworkX.

Todos os valores abaixo são HIPÓTESES de protótipo, não requisitos da NASA.
"""
import math

import numpy as np

PARAMETROS = {
    "resolucao_m": 20.0,
    # Velocidade máxima de caminhada com traje (km/h). Hipótese: metade da
    # velocidade máxima da função de Tobler (6 km/h) para um astronauta com traje.
    "velocidade_max_kmh": 3.0,
    # Inclinação (graus) acima da qual a célula é considerada intransponível.
    "inclinacao_max_graus": 25.0,
    # Rugosidade (TRI, metros) a partir da qual o risco de rugosidade satura.
    "rugosidade_ref_m": 5.0,
    # Pesos do índice de risco da célula (somam 1).
    "peso_inclinacao": 0.6,
    "peso_rugosidade": 0.4,
    # Peso do risco no custo da rota de menor risco.
    "alfa_risco": 6.0,
    # Tempo de parada em cada ponto científico (minutos).
    "parada_min": 20.0,
}

VIZINHOS = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def inclinacao_graus(elev: np.ndarray, res: float) -> np.ndarray:
    """Inclinação por diferenças centrais (bordas com diferença unilateral)."""
    dzdy, dzdx = np.gradient(elev.astype(np.float64), res)
    return np.degrees(np.arctan(np.hypot(dzdx, dzdy)))


def rugosidade_tri(elev: np.ndarray) -> np.ndarray:
    """Índice de rugosidade do terreno: média do |Δz| para os 8 vizinhos válidos."""
    z = elev.astype(np.float64)
    h, w = z.shape
    soma = np.zeros_like(z)
    cont = np.zeros_like(z)
    for dr, dc in VIZINHOS:
        r0, r1 = max(0, -dr), h - max(0, dr)
        c0, c1 = max(0, -dc), w - max(0, dc)
        soma[r0:r1, c0:c1] += np.abs(z[r0 + dr:r1 + dr, c0 + dc:c1 + dc] - z[r0:r1, c0:c1])
        cont[r0:r1, c0:c1] += 1
    return soma / cont


def risco_celula(incl: np.ndarray, tri: np.ndarray, p=PARAMETROS) -> np.ndarray:
    ri = np.minimum(incl / p["inclinacao_max_graus"], 1.0) ** 2
    rr = np.minimum(tri / p["rugosidade_ref_m"], 1.0)
    return p["peso_inclinacao"] * ri + p["peso_rugosidade"] * rr


def velocidade_kmh(declive: float, p=PARAMETROS) -> float:
    """Função de Tobler escalada: máximo em declive de -5 %."""
    return p["velocidade_max_kmh"] * math.exp(-3.5 * abs(declive + 0.05))


def custos_aresta(za: float, zb: float, dh: float, risco_b: float, p=PARAMETROS):
    """Retorna (distância 3D em m, tempo em s, custo de risco) do passo a→b."""
    dz = zb - za
    dist = math.hypot(dh, dz)
    tempo = dist / (velocidade_kmh(dz / dh, p) / 3.6)
    return dist, tempo, tempo * (1.0 + p["alfa_risco"] * risco_b)
