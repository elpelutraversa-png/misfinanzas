"""Mis finanzas · carga de mensajes de WhatsApp desde GitHub (con la PC y el celular apagados).

Lo corre GitHub Actions (.github/workflows/cargar.yml del repositorio) cuando el bot recibe un
mensaje y además una vez por hora. Usa exactamente el mismo motor que la PC y el celular (viene
adentro de python.json): baja los datos de la nube, toma los mensajes pendientes del buzón, los
convierte en movimientos y los guarda en la nube. Las apps los traen solas al abrirse.

Los registros de GitHub de un repositorio público los puede ver cualquiera: por eso acá solo se
muestran cantidades, nunca el contenido de los mensajes ni montos.

Necesita los secretos MF_CORREO y MF_CLAVE (usuario de la nube) y la variable TZ con la zona
horaria (America/Montevideo) para que las fechas y horas queden bien.
"""
import json
import logging
import os
import sys
import tempfile
from pathlib import Path


def main():
    correo = os.environ.get("MF_CORREO", "").strip()
    clave = os.environ.get("MF_CLAVE", "")
    if not correo or not clave:
        print("Faltan los secretos MF_CORREO y MF_CLAVE (GitHub → Settings → Secrets → Actions).")
        return 1
    logging.basicConfig(level=logging.CRITICAL)     # nada de detalles en el registro público

    carpeta = Path(tempfile.mkdtemp(prefix="mf-"))
    codigo = carpeta / "motor"
    codigo.mkdir()
    paquete = json.loads((Path(__file__).resolve().parent / "python.json").read_text(encoding="utf-8"))
    for nombre, contenido in paquete.items():
        if nombre != "movil.py":                    # el puente del navegador no hace falta acá
            (codigo / nombre).write_text(contenido, encoding="utf-8")
    sys.path.insert(0, str(codigo))

    import servidor
    import sincro
    import whatsapp
    print("Motor", servidor.VERSION)

    sesion = sincro.Sesion(lambda: {}, lambda datos: None)
    try:
        sesion.entrar(correo, clave)
    except sincro.ErrorNube as error:
        print("No se pudo entrar a la nube:", "usuario o contraseña incorrectos"
              if isinstance(error, sincro.NoAutorizado) else "sin conexión")
        return 1
    nube = sincro.Nube(sesion.token)

    datos = carpeta / "datos"
    datos.mkdir()
    sincro.bajar_base(nube, datos / "finanzas.db")
    app = servidor.Aplicacion(codigo, carpeta_datos=datos)
    app.sesion_nube = sesion
    app.nube = nube
    app.sincro.nube = nube
    app.sincro._escribir("dispositivo", "github")
    app.base._con.commit()
    whatsapp.TOKEN_NUBE = sesion.token              # entra al buzón con la sesión, como el celular

    traidos = app.sincro.traer()
    print("Datos al día (", traidos, "cambios recientes )")
    informe = whatsapp.revisar(app.base, automatico=True)
    resumen = {k: informe.get(k, 0) for k in ("movimientos", "cargados", "revisar", "no_entendidos",
                                               "audios_esperando")}
    print("Resultado:", "ok" if informe.get("ok") else "con problemas", json.dumps(resumen))
    mensaje = informe.get("mensaje") or ""
    if not informe.get("ok") and not mensaje.startswith("Falló"):   # los avisos conocidos no llevan datos
        print("Detalle:", mensaje[:120])
    app.sincro.subir_copia_si_hace_falta()
    app.base.cerrar()
    return 0 if informe.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
