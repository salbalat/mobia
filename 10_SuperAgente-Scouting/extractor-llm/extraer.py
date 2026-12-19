#!/usr/bin/env python3
"""
Extractor de RESPALDO para avisos de portales que el parser determinista no sabe partir.

Qué hace y qué NO hace:
  - Recibe por stdin el TEXTO de un correo de alerta que YA está en nuestro buzón
    ({"portal": "...", "asunto": "...", "texto": "..."}) y devuelve por stdout
    {"anuncios": [...]} con lo que el LLM local (Ollama) encuentra en él.
  - NUNCA descarga nada: a ScrapeGraphAI se le pasa el texto como `source`, no una URL.
    El guardrail del proyecto (sin scraping de portales) sigue intacto.
  - No decide nada: el lado Node (src/fuentes/extractor-llm.js) descarta todo anuncio
    cuya url, precio o m² no aparezcan literalmente en el correo original.

Configuración (entorno):
  SCOUT_LLM_MODELO   modelo de Ollama (por defecto qwen2.5:14b)
  SCOUT_LLM_URL      base de Ollama (por defecto la del anfitrión Windows vista desde WSL)
"""
import json
import os
import subprocess
import sys


def ollama_por_defecto() -> str:
    # Ollama corre en Windows; desde WSL se llega por la puerta de enlace por defecto.
    try:
        ruta = subprocess.run(["ip", "route"], capture_output=True, text=True, timeout=5).stdout
        for linea in ruta.splitlines():
            if linea.startswith("default"):
                return f"http://{linea.split()[2]}:11434"
    except Exception:
        pass
    return "http://127.0.0.1:11434"


PROMPT = (
    "Este texto es un correo de alerta de un portal inmobiliario con uno o varios anuncios. "
    "Devuelve una lista 'anuncios'. Por cada anuncio: url (la del anuncio, copiada tal cual del texto), "
    "titulo, precio (número en euros, sin puntos), m2 (número), habitaciones (número), "
    "anunciante ('particular', 'agencia' o 'desconocido' si el texto no lo dice). "
    "Si un dato no aparece en el texto, pon null. No inventes anuncios ni datos."
)


def main() -> int:
    entrada = json.load(sys.stdin)
    texto = str(entrada.get("texto") or "")
    if not texto.strip():
        json.dump({"anuncios": []}, sys.stdout)
        return 0

    from scrapegraphai.graphs import SmartScraperGraph  # import tardío: arranque rápido si no hay texto

    config = {
        "llm": {
            "model": "ollama/" + os.environ.get("SCOUT_LLM_MODELO", "qwen2.5:14b"),
            "base_url": os.environ.get("SCOUT_LLM_URL") or ollama_por_defecto(),
            "format": "json",
            "temperature": 0,
            "model_tokens": 8192,
        },
        "verbose": False,
        "headless": True,
    }
    fuente = f"Portal: {entrada.get('portal')}\nAsunto: {entrada.get('asunto') or ''}\n\n{texto}"
    grafo = SmartScraperGraph(prompt=PROMPT, source=fuente, config=config)
    res = grafo.run() or {}
    # ScrapeGraphAI envuelve a veces la respuesta en {"content": ...}
    if isinstance(res, dict) and "content" in res and "anuncios" not in res:
        res = res["content"]
    if isinstance(res, list):
        res = {"anuncios": res}
    anuncios = res.get("anuncios") if isinstance(res, dict) else None
    json.dump({"anuncios": anuncios if isinstance(anuncios, list) else []}, sys.stdout, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # el lado Node trata cualquier fallo como "sin respaldo"
        json.dump({"anuncios": [], "error": f"{type(e).__name__}: {e}"}, sys.stdout)
        sys.exit(0)
