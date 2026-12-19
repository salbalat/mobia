#!/usr/bin/env python3
"""Copia de seguridad de Mobia (la lanza mediterra-copia.timer cada noche).

1. Copia en caliente del fichero SQLite (segura con la app funcionando) y comprobación.
2. Una copia por día de la semana en ~/datos/casasdelmediterraneo/copias/: la de hace 7 días
   se sobrescribe, así nunca hace falta borrar nada (mismo método que FJ Health).
3. Esa copia, CIFRADA (AES-256, llave en la caja: propio/casasdelmediterraneo/copia_cifrado),
   a Dropbox: HomeAI-copias/casasdelmediterraneo/. Dropbox solo ve un fichero ilegible.
   Antes de subirla se comprueba que se descifra igual que el original.

Recuperar una copia (no toca la base de datos en uso):
    python3 copia.py --recuperar <día> <fichero de salida> [--dropbox]
"""
import hashlib
import os
import sqlite3
import subprocess
import sys
import tempfile
from datetime import date

sys.path.insert(0, os.path.expanduser("~/.config/claves/lib"))
from claves import clave  # noqa: E402

DATOS = os.path.expanduser("~/datos/casasdelmediterraneo")
BD = os.path.join(DATOS, "mediterra.db")
COPIAS = os.path.join(DATOS, "copias")
DROPBOX = "dropbox:HomeAI-copias/casasdelmediterraneo"
RCLONE = os.path.expanduser("~/bin/rclone")
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
LLAVE = "propio/casasdelmediterraneo/copia_cifrado"


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def openssl(modo, entrada, salida):
    # La llave entra por la entrada estándar: no aparece en la lista de procesos ni en logs.
    args = ["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-salt",
            "-in", entrada, "-out", salida, "-pass", "stdin"]
    if modo == "descifrar":
        args.insert(2, "-d")
    subprocess.run(args, input=(clave(LLAVE) + "\n").encode(), check=True, capture_output=True)


def comprobar(p):
    c = sqlite3.connect(p)
    ok = c.execute("PRAGMA integrity_check").fetchone()[0]
    por_col = dict(c.execute("SELECT col, COUNT(*) FROM docs GROUP BY col").fetchall())
    c.close()
    return ok, por_col


def copiar():
    os.makedirs(COPIAS, mode=0o700, exist_ok=True)
    dia = DIAS[date.today().weekday()]
    destino = os.path.join(COPIAS, f"mediterra-{dia}.db")
    temporal = destino + ".nueva"
    origen = sqlite3.connect(BD)
    copia = sqlite3.connect(temporal)
    with copia:
        origen.backup(copia)
    origen.close()
    copia.close()
    ok, por_col = comprobar(temporal)
    if ok != "ok" or not por_col:
        os.remove(temporal)
        sys.exit(f"La copia no está bien ({ok}, {por_col}); se conserva la anterior.")
    os.chmod(temporal, 0o600)
    os.replace(temporal, destino)
    print(f"Copia en el servidor: {destino} · {sum(por_col.values())} registros {por_col}")

    with tempfile.TemporaryDirectory(dir=DATOS) as tmp:
        cifrada = os.path.join(tmp, f"mediterra-{dia}.db.cifrada")
        vuelta = os.path.join(tmp, "comprobacion.db")
        openssl("cifrar", destino, cifrada)
        openssl("descifrar", cifrada, vuelta)
        if sha(vuelta) != sha(destino):
            sys.exit("La copia cifrada no se descifra igual que el original: no se sube.")
        subprocess.run([RCLONE, "copyto", cifrada, f"{DROPBOX}/mediterra-{dia}.db.cifrada"],
                       check=True, capture_output=True)
    print(f"Copia cifrada en Dropbox: {DROPBOX}/mediterra-{dia}.db.cifrada")


def recuperar(dia, salida, de_dropbox):
    if os.path.abspath(salida) == os.path.abspath(BD):
        sys.exit("No se recupera encima de la base de datos en uso: elige otro fichero de salida.")
    if os.path.exists(salida):
        sys.exit(f"{salida} ya existe: no se pisa.")
    if de_dropbox:
        with tempfile.TemporaryDirectory(dir=DATOS) as tmp:
            cifrada = os.path.join(tmp, "bajada.db.cifrada")
            subprocess.run([RCLONE, "copyto", f"{DROPBOX}/mediterra-{dia}.db.cifrada", cifrada],
                           check=True, capture_output=True)
            openssl("descifrar", cifrada, salida)
    else:
        origen = sqlite3.connect(os.path.join(COPIAS, f"mediterra-{dia}.db"))
        copia = sqlite3.connect(salida)
        with copia:
            origen.backup(copia)
        origen.close()
        copia.close()
    os.chmod(salida, 0o600)
    ok, por_col = comprobar(salida)
    print(f"Recuperada en {salida}: {ok} · {sum(por_col.values())} registros {por_col}")


if __name__ == "__main__":
    if len(sys.argv) >= 4 and sys.argv[1] == "--recuperar":
        recuperar(sys.argv[2], sys.argv[3], "--dropbox" in sys.argv)
    else:
        copiar()
