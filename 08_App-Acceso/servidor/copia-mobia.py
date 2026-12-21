#!/usr/bin/env python3
"""Copia de seguridad LOCAL de la base de Mobia (la lanza mobia-copia.timer cada noche, 03:50).

Igual que la de Casas (copia.py) en lo local, pero sobre la base de Mobia y en su propia carpeta.
No sube nada fuera del servidor: la subida cifrada a Dropbox no está incluida.

1. Copia en caliente del fichero SQLite y comprobación.
2. Una copia por día de la semana en ~/datos/mobia/copias/ (la de hace 7 días se sobrescribe).
"""
import os
import sqlite3
import sys
from datetime import date

DATOS = os.path.expanduser("~/datos/mobia")
BD = os.path.join(DATOS, "mobia.db")
COPIAS = os.path.join(DATOS, "copias")
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]


def comprobar(p):
    c = sqlite3.connect(p)
    ok = c.execute("PRAGMA integrity_check").fetchone()[0]
    filas = c.execute("SELECT COUNT(*) FROM docs").fetchone()[0]
    c.close()
    return ok, filas


def copiar():
    os.makedirs(COPIAS, mode=0o700, exist_ok=True)
    dia = DIAS[date.today().weekday()]
    destino = os.path.join(COPIAS, f"mobia-{dia}.db")
    temporal = destino + ".nueva"
    origen = sqlite3.connect(BD)
    copia = sqlite3.connect(temporal)
    with copia:
        origen.backup(copia)
    origen.close()
    copia.close()
    ok, filas = comprobar(temporal)
    if ok != "ok" or not filas:
        os.remove(temporal)
        sys.exit(f"La copia no está bien ({ok}, {filas}); se conserva la anterior.")
    os.chmod(temporal, 0o600)
    os.replace(temporal, destino)
    print(f"Copia de Mobia: {destino} · {filas} registros · integridad {ok}")


if __name__ == "__main__":
    copiar()
