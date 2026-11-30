"""Recorta e processa os dados de dados/cache/ e gera os arquivos do site.

Saídas:
- js/terreno.js           grade de elevação (CTX DTM 20 m) + parâmetros do modelo
- img/jezero_ctx.jpg      imagem CTX (ortomosaico 6 m reamostrado para 10 m)
- js/ciencia.js           pontos científicos (amostras do Perseverance) e trajeto do rover
- js/clima.js             resumo mensal do REMS (Curiosity, cratera Gale)
- dados/processados/*.csv tabelas legíveis dos mesmos dados

Uso: python3 analise/coletar.py && python3 analise/preparar.py
"""
import base64
import csv
import html
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

sys.path.insert(0, str(Path(__file__).resolve().parent))
from modelo_rotas import PARAMETROS, inclinacao_graus, rugosidade_tri  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "dados" / "cache"
PROC = RAIZ / "dados" / "processados"

R_MARTE = 3396190.0  # raio da esfera Mars 2000 usada na projeção dos produtos USGS
M_POR_GRAU = R_MARTE * math.pi / 180
# Região de estudo: cratera Jezero, do assoalho (local de pouso) até a borda oeste.
LON_MIN, LON_MAX = 77.25, 77.48
LAT_MIN, LAT_MAX = 18.40, 18.505

DTM = CACHE / "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif"
ORTO = CACHE / "JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif"


def js(nome: str, conteudo: str) -> None:
    (RAIZ / "js" / nome).write_text(
        "// Arquivo gerado por analise/preparar.py — não editar à mão.\n" + conteudo, encoding="utf-8"
    )


def recortar_dtm():
    with rasterio.open(DTM) as d:
        janela = from_bounds(LON_MIN * M_POR_GRAU, LAT_MIN * M_POR_GRAU, LON_MAX * M_POR_GRAU,
                             LAT_MAX * M_POR_GRAU, d.transform).round_offsets().round_lengths()
        elev = d.read(1, window=janela).astype(np.float64)
        t = d.window_transform(janela)
        if np.any(elev < -1e30):
            raise SystemExit("DTM com lacunas na região escolhida")
    x0, y0 = t.c, t.f
    return elev, x0, y0


def gerar_terreno(elev, x0, y0):
    h, w = elev.shape
    dm = np.round(elev * 10).astype("<i2")  # decímetros
    elev_q = dm.astype(np.float64) / 10
    res = PARAMETROS["resolucao_m"]
    incl = inclinacao_graus(elev_q, res)
    tri = rugosidade_tri(elev_q)
    info = {
        "largura": w, "altura": h, "resolucao_m": res,
        "x0_m": x0, "y0_m": y0, "m_por_grau": M_POR_GRAU,
        "lon_min": x0 / M_POR_GRAU, "lon_max": (x0 + w * res) / M_POR_GRAU,
        "lat_max": y0 / M_POR_GRAU, "lat_min": (y0 - h * res) / M_POR_GRAU,
        "fonte": "USGS Astrogeology / Mars 2020 TRN — CTX DTM 20 m (JEZ_ctx_B_soc_008)",
        "elev_min_m": float(elev_q.min()), "elev_max_m": float(elev_q.max()),
        "inclinacao_p50": float(np.percentile(incl, 50)), "inclinacao_p99": float(np.percentile(incl, 99)),
        "tri_p50": float(np.percentile(tri, 50)), "tri_p99": float(np.percentile(tri, 99)),
        "frac_intransponivel": float((incl > PARAMETROS["inclinacao_max_graus"]).mean()),
    }
    b64 = base64.b64encode(dm.tobytes()).decode()
    js("terreno.js",
       f"export const PARAMETROS = {json.dumps(PARAMETROS, ensure_ascii=False)};\n"
       f"export const GRADE = {json.dumps(info, ensure_ascii=False)};\n"
       f"export const ELEVACAO_DM_B64 = '{b64}';\n")
    return info


def gerar_imagem(info):
    res_img = 10.0
    w = int(round(info["largura"] * info["resolucao_m"] / res_img))
    h = int(round(info["altura"] * info["resolucao_m"] / res_img))
    with rasterio.open(ORTO) as d:
        x0, y0 = info["x0_m"], info["y0_m"]
        janela = from_bounds(x0, y0 - info["altura"] * info["resolucao_m"],
                             x0 + info["largura"] * info["resolucao_m"], y0, d.transform)
        a = d.read(1, window=janela, out_shape=(h, w), resampling=Resampling.average).astype(np.float64)
    validos = a[a > 0]
    lo, hi = np.percentile(validos, [1, 99.5])
    a = np.clip((a - lo) / (hi - lo), 0, 1) ** 0.9
    rgb = np.stack([a * 255, a * 205 + 12, a * 170 + 8], axis=-1)  # tom marciano aplicado ao cinza
    (RAIZ / "img").mkdir(exist_ok=True)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(RAIZ / "img" / "jezero_ctx.jpg", quality=82,
                                                                 optimize=True, progressive=True)


def amostras():
    texto = (CACHE / "mars_rock_samples.html").read_text(encoding="utf-8", errors="ignore")
    texto = re.sub(r"<script.*?</script>|<style.*?</style>", "", texto, flags=re.S)
    linhas = [s.strip() for s in html.unescape(re.sub(r"<[^>]+>", "\n", texto)).split("\n") if s.strip()]
    regs = []
    for i, s in enumerate(linhas):
        m = re.match(r"Sample No\. (\d+)$", s)
        if not m:
            continue
        r = {"amostra": linhas[i - 1], "numero": int(m.group(1))}
        j = i + 1
        while j < min(len(linhas) - 1, i + 22) and not linhas[j].startswith("Sample No."):
            chave = linhas[j].replace("\xa0", " ")
            if chave.endswith(":"):
                r[chave[:-1].strip()] = linhas[j + 1].strip()
                j += 2
            elif linhas[j + 1].startswith(":"):
                r[chave.strip()] = linhas[j + 1][1:].strip()
                j += 2
            else:
                j += 1
        regs.append(r)
    return regs


def posicao_no_sol(waypoints, sol):
    anteriores = [p for p in waypoints if p["sol"] <= sol]
    return anteriores[-1] if anteriores else None


VALOR_CIENTIFICO = {  # hipótese da equipe (1–5) para priorizar coleta
    "Sedimentary": 5, "Silica-cemented Carbonate": 5, "Serpentinite": 5,
    "Igneous/impactite": 4, "Igneous": 4, "Igneous or sedimentary": 4,
    "Likely mixed sedimentary and igneous grains": 3, "n/a": 1,
}
TIPO_PT = {
    "Sedimentary": "Sedimentar", "Silica-cemented Carbonate": "Carbonato cimentado por sílica",
    "Serpentinite": "Serpentinito", "Igneous/impactite": "Ígnea / impactito", "Igneous": "Ígnea",
    "Igneous or sedimentary": "Ígnea ou sedimentar",
    "Likely mixed sedimentary and igneous grains": "Regolito (grãos sedimentares e ígneos)", "n/a": "Atmosfera",
    "Not reported": "Não informado pela NASA",
}
NOTAS = {
    "Sid": "Unidade Séítah: rocha ígnea rica em olivina, formada pelo resfriamento lento de magma.",
    "Rochette": "Primeiras amostras de rocha do Perseverance, na formação Máaz do assoalho da cratera.",
    "Wildcat Ridge": "Rocha sedimentar de granulação fina na frente do delta; o SHERLOC detectou sinais compatíveis com moléculas orgânicas.",
    "Skinner Ridge": "Arenito da frente do delta, transportado por água para o antigo lago de Jezero.",
    "Bunsen Peak": "Rocha com carbonato cimentado por sílica — minerais que podem preservar registros de ambientes aquosos.",
    "Cheyava Falls": "Rocha da formação Bright Angel com “manchas de leopardo”; a NASA a descreveu como potencial bioassinatura (não confirmada).",
    "Tablelands": "Serpentinito: rocha que se forma pela interação de água com rochas ricas em olivina.",
}


def zona(lon):
    if lon > 77.42:
        return "Assoalho da cratera"
    if lon > 77.395:
        return "Frente do delta"
    if lon > 77.33:
        return "Topo do delta"
    return "Margem e borda da cratera"


def gerar_ciencia(info):
    wps = [f["properties"] for f in json.loads((CACHE / "M20_waypoints.json").read_text())["features"]]
    regs = amostras()
    linhas_csv = []
    locais = {}
    for r in regs:
        try:
            sol = int(r.get("Sol Sealed", ""))
        except ValueError:
            continue
        p = posicao_no_sol(wps, sol)
        if p is None:
            continue
        tipo = r.get("Rock Type", "Not reported")
        feat = r.get("Feature Name", r["amostra"])
        linha = {"numero": r["numero"], "amostra": r["amostra"], "local": feat, "tipo_amostra": r.get("Sample Type", ""),
                 "tipo_rocha": tipo, "sol_selada": sol, "data_selada": r.get("Date Sealed", ""),
                 "local_atual": r.get("Current Location", ""), "lon": round(p["lon"], 6), "lat": round(p["lat"], 6),
                 "sol_posicao": p["sol"]}
        linhas_csv.append(linha)
        if not (info["lon_min"] <= p["lon"] <= info["lon_max"] and info["lat_min"] <= p["lat"] <= info["lat_max"]):
            continue
        loc = locais.setdefault(feat, {"id": re.sub(r"\W+", "-", feat.lower()).strip("-"), "nome": feat,
                                       "lon": p["lon"], "lat": p["lat"], "amostras": [], "valor": 0})
        loc["amostras"].append({"nome": r["amostra"], "numero": r["numero"], "sol": sol, "tipo": TIPO_PT.get(tipo, tipo),
                                "local_atual": "Depósito Three Forks" if "Depot" in linha["local_atual"] else "Rover"})
        loc["valor"] = max(loc["valor"], VALOR_CIENTIFICO.get(tipo, 3))
        loc["tipo"] = TIPO_PT.get(tipo, tipo)
    pois = []
    for loc in locais.values():
        loc["zona"] = zona(loc["lon"])
        loc["nota"] = NOTAS.get(loc["nome"], "")
        loc["lon"], loc["lat"] = round(loc["lon"], 6), round(loc["lat"], 6)
        pois.append(loc)
    pois.sort(key=lambda x: x["amostras"][0]["sol"])
    base = wps[0]
    base_info = {"id": "base", "nome": "Base hipotética (local de pouso Octavia E. Butler)",
                 "lon": round(base["lon"], 6), "lat": round(base["lat"], 6),
                 "nota": "Primeira localização do Perseverance (sol 13). Usada aqui como habitat fictício."}

    trav = json.loads((CACHE / "M20_traverse.json").read_text())["features"]
    pts = []
    for f in trav:
        for lon, lat, *_ in f["geometry"]["coordinates"]:
            if pts and abs(pts[-1][0] - lon) < 2e-4 and abs(pts[-1][1] - lat) < 2e-4:
                continue
            pts.append([round(lon, 5), round(lat, 5)])
    sol_final = trav[-1]["properties"]["sol"]
    dist_km = wps[-1].get("dist_km")

    with open(PROC / "amostras_perseverance.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(linhas_csv[0].keys()))
        wr.writeheader()
        wr.writerows(linhas_csv)
    js("ciencia.js",
       f"export const BASE = {json.dumps(base_info, ensure_ascii=False)};\n"
       f"export const PONTOS = {json.dumps(pois, ensure_ascii=False)};\n"
       f"export const TRAJETO = {{\"sol_final\": {sol_final}, \"dist_km\": {json.dumps(dist_km)}, \"pontos\": {json.dumps(pts)}}};\n")
    return pois


def gerar_clima():
    sols = json.loads((CACHE / "msl_rems_weather.json").read_text())["soles"]
    grupos = defaultdict(lambda: {"min": [], "max": [], "p": [], "n": 0, "ensolarado": 0})
    datas = []
    for s in sols:
        mes = s.get("season", "")
        m = re.match(r"Month (\d+)", mes)
        if not m:
            continue
        g = grupos[int(m.group(1))]
        try:
            g["min"].append(float(s["min_temp"]))
            g["max"].append(float(s["max_temp"]))
            g["p"].append(float(s["pressure"]))
        except (ValueError, TypeError):
            continue
        g["n"] += 1
        g["ensolarado"] += s.get("atmo_opacity") == "Sunny"
        datas.append(s["terrestrial_date"])
    meses = []
    for mes in range(1, 13):
        g = grupos[mes]
        meses.append({"mes": mes, "ls_ini": (mes - 1) * 30, "n_sols": g["n"],
                      "tmin_media": round(float(np.mean(g["min"])), 1), "tmin_extrema": min(g["min"]),
                      "tmax_media": round(float(np.mean(g["max"])), 1), "tmax_extrema": max(g["max"]),
                      "pressao_media_pa": round(float(np.mean(g["p"])), 0),
                      "frac_ensolarado": round(g["ensolarado"] / g["n"], 3)})
    with open(PROC / "rems_mensal.csv", "w", newline="", encoding="utf-8") as fh:
        wr = csv.DictWriter(fh, fieldnames=list(meses[0].keys()))
        wr.writeheader()
        wr.writerows(meses)
    meta = {"inicio": min(datas), "fim": max(datas), "n_sols": len(datas),
            "fonte": "REMS / Curiosity (cratera Gale) — boletim de divulgação do Centro de Astrobiología (CAB) via mars.nasa.gov"}
    js("clima.js", f"export const CLIMA_META = {json.dumps(meta, ensure_ascii=False)};\n"
                   f"export const CLIMA_MENSAL = {json.dumps(meses, ensure_ascii=False)};\n")


def main():
    PROC.mkdir(parents=True, exist_ok=True)
    elev, x0, y0 = recortar_dtm()
    info = gerar_terreno(elev, x0, y0)
    gerar_imagem(info)
    pois = gerar_ciencia(info)
    gerar_clima()
    print(json.dumps(info, indent=1))
    print(len(pois), "locais científicos na região")


if __name__ == "__main__":
    main()
