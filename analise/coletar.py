"""Baixa os dados públicos usados pelo MarsPath AI para dados/cache/.

Fontes (todas públicas, sem chave de API):
- USGS Astrogeology / Mars 2020 TRN: DTM CTX 20 m e ortomosaico CTX 6 m da cratera Jezero.
- NASA Mars 2020 (MMGIS): waypoints e trajeto do rover Perseverance.
- NASA Science: página oficial das amostras de rocha coletadas pelo Perseverance.
- NASA/CAB REMS (Curiosity, cratera Gale): boletim meteorológico histórico de divulgação.

Uso: python3 analise/coletar.py  (arquivos já baixados não são baixados de novo)
"""
from pathlib import Path
import urllib.request

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "dados" / "cache"

USGS = "https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/mars2020_trn/CTX/"
FONTES = {
    "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif": USGS
    + "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.tif",
    "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.xml": USGS
    + "JEZ_ctx_B_soc_008_DTM_MOLAtopography_DeltaGeoid_20m_Eqc_latTs0_lon0.xml",
    "JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif": USGS
    + "JEZ_ctx_B_soc_008_orthoMosaic_6m_Eqc_latTs0_lon0.tif",
    "M20_waypoints.json": "https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json",
    "M20_traverse.json": "https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_traverse.json",
    "mars_rock_samples.html": "https://science.nasa.gov/mission/mars-2020-perseverance/mars-rock-samples/",
    "msl_rems_weather.json": "https://mars.nasa.gov/rss/api/?feed=weather&category=msl&feedtype=json",
}


def baixar(nome: str, url: str) -> None:
    destino = CACHE / nome
    if destino.exists() and destino.stat().st_size > 0:
        print(f"ok (cache)  {nome}")
        return
    print(f"baixando    {nome}")
    pedido = urllib.request.Request(url, headers={"User-Agent": "MarsPathAI/1.0 (Space Apps 2026)"})
    with urllib.request.urlopen(pedido, timeout=300) as resp:
        destino.write_bytes(resp.read())


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    for nome, url in FONTES.items():
        baixar(nome, url)


if __name__ == "__main__":
    main()
