"""
envio_whatsapp_pacientes.py
============================
Automatiza el envío de mensajes de WhatsApp a pacientes a partir
de un archivo Excel de agenda médica usando pywhatkit y pandas.

Requisitos:
    pip install pandas openpyxl pywhatkit pyautogui

Uso:
    python envio_whatsapp_pacientes.py
"""

import time
import re
import unicodedata
import webbrowser
import urllib.parse
import pyautogui
import pandas as pd


ARCHIVO_ENTRADA    = "28J.xlsx"
ARCHIVO_SALIDA     = "resultado_envios.xlsx"

PAUSA_ENTRE_ENVIOS = 15   # segundos entre mensajes
ESPERA_CARGA_WEB   = 12   # segundos para que cargue WhatsApp Web antes de enviar

DIRECCION            = "Centro Médico Medfam Aurora (Calle 12 No. 32-58, sexto piso)"
TELEFONO_CONSULTORIO = "6027244304"

def normalizar(texto: str) -> str:
    texto = texto.strip().lower()
    return "".join(
        c for c in unicodedata.normalize("NFD", texto)
        if unicodedata.category(c) != "Mn"
    )


def buscar_columna(df: pd.DataFrame, *palabras_clave):
    for col in df.columns:
        col_norm = normalizar(col)
        if any(kw in col_norm for kw in palabras_clave):
            return col
    return None


def preparar_telefono(telefono) -> str:
    telefono_str = str(telefono).strip()
    if telefono_str.endswith(".0"):
        telefono_str = telefono_str[:-2]
    tiene_mas    = telefono_str.startswith("+")
    solo_digitos = re.sub(r"\D", "", telefono_str)
    if not solo_digitos:
        return ""
    if solo_digitos.startswith("57") and len(solo_digitos) >= 12:
        return f"+{solo_digitos}"
    if len(solo_digitos) == 10:
        return f"+57{solo_digitos}"
    if tiene_mas:
        return f"+{solo_digitos}"
    return solo_digitos


def formatear_hora(hora) -> str:
    if hora is None:
        return "N/A"
    hora_str = str(hora).strip()
    return "N/A" if hora_str in ("", "nan", "NaT") else hora_str


def es_premium(especialidad) -> bool:
    if pd.isna(especialidad):
        return False
    return "premium" in str(especialidad).lower()


def construir_mensaje(nombre: str, fecha: str, hora_str: str,
                      doctor: str, premium: bool) -> str:
    mensaje = (
        f"{nombre.strip()}: su cita ha sido programada para el {fecha} "
        f"a las {hora_str} con {doctor.strip()}, especialista en medicina interna, "
        f"en el {DIRECCION}."
    )
    if not premium:
        mensaje += (
            "\n\n📌 Por favor traer:\n"
            "✔ Orden médica o remisión\n"
            "✔ Historia clínica\n"
            "✔ Reporte de exámenes"
        )
    mensaje += (
        f"\n\n⏰ Se recomienda llegar 25 minutos antes para realizar el proceso de facturación."
        f"\n📞 Si no puede asistir, por favor comunicarse al {TELEFONO_CONSULTORIO} "
        f"para reprogramar su cita."
        f"\n✅ Si va a asistir, por favor responder con un ok para confirmar su asistencia."
        f"\n\n*Nota: Si usted es paciente de un municipio, debe traer la orden médica y la autorización.* *Por favor, verifique que todos los datos de la orden médica coincidan con los de la autorización.* *Si su orden de control ya venció, debe solicitar una nueva en su centro de salud. La orden debe indicar consulta de control o consulta de seguimiento por medicina interna.* Finalmente, recuerde que esta orden debe estar autorizada por el representante de Sanitas en su municipio antes de asistir a la cita.*"
        f"\n\nQue tenga un excelente día. 😊"
        f"\n\n*Señor(a) usuario(a): Si su atención corresponde a un municipio y requiere ser atendido(a) en MEDFAM, tenga en cuenta que la autorización debe coincidir con la orden médica.Es decir, si la orden médica es de primera vez, la autorización también debe estar registrada como primera vez. Si la orden médica es de control o seguimiento, la autorización también debe corresponder a control o seguimiento. En caso de presentar alguna inconsistencia, por favor realizar el cambio correspondiente con el médico tratante o directamente con su EPS, según corresponda. Recuerde que, si la orden médica y la autorización no coinciden, o si la autorización no se encuentra vigente, no será posible realizar la atención. Evite inconvenientes y revise sus documentos antes de asistir a la cita.*"
    )
    return mensaje


def enviar_whatsapp(telefono_completo: str, mensaje: str) -> None:
    """
    Abre WhatsApp Web con el mensaje prellenado en la URL,
    espera a que cargue, presiona Enter para enviar
    y cierra la pestaña con Ctrl+W. Todo en la misma pestaña.
    """
    # Codificar el mensaje para la URL de WhatsApp Web
    mensaje_encoded = urllib.parse.quote(mensaje)
    url = f"https://web.whatsapp.com/send?phone={telefono_completo}&text={mensaje_encoded}"

    # Abrir en el navegador predeterminado (reutiliza ventana existente, abre nueva pestaña)
    webbrowser.open(url)

    # Esperar a que WhatsApp Web cargue completamente
    print(f"  ⏳ Esperando {ESPERA_CARGA_WEB}s para que cargue WhatsApp Web...")
    time.sleep(ESPERA_CARGA_WEB)

    # Presionar Enter para enviar el mensaje (el campo de texto ya tiene el foco)
    pyautogui.press("enter")
    time.sleep(2)  # Pequeña pausa para que el mensaje se envíe

    # Cerrar la pestaña actual
    pyautogui.hotkey("ctrl", "w")
    time.sleep(1)


# ──────────────────────────────────────────────
# FLUJO PRINCIPAL
# ──────────────────────────────────────────────

def main():
    print("=" * 55)
    print("   ENVÍO AUTOMÁTICO DE WHATSAPP — AGENDA MÉDICA")
    print("=" * 55)

    # 1. Leer Excel completo como strings
    try:
        df = pd.read_excel(ARCHIVO_ENTRADA, dtype=str)
    except FileNotFoundError:
        print(f"\n❌ No se encontró '{ARCHIVO_ENTRADA}'.")
        print("   Asegúrate de que esté en la misma carpeta que este script.")
        return

    # 2. Mapear columnas reales
    col_hora         = buscar_columna(df, "hora")
    col_nombre       = buscar_columna(df, "nombre")
    col_telefono     = buscar_columna(df, "telefono", "tel")
    col_especialidad = buscar_columna(df, "especialidad")
    col_comentarios  = buscar_columna(df, "comentarios")

    faltantes = {
        k: v for k, v in {
            "hora": col_hora, "nombre": col_nombre, "telefono": col_telefono,
            "especialidad": col_especialidad, "comentarios": col_comentarios,
        }.items() if v is None
    }
    if faltantes:
        print(f"\n❌ No se encontraron columnas para: {list(faltantes.keys())}")
        print(f"   Columnas en el archivo: {list(df.columns)}")
        return

    print(f"\n✅ Columnas detectadas:")
    print(f"   Hora: '{col_hora}' | Nombre: '{col_nombre}'")
    print(f"   Teléfono: '{col_telefono}' | Especialidad: '{col_especialidad}'")

    # 3. Solicitar datos al usuario
    print()
    nombre_doctor = input("👨‍⚕️  Ingresa el nombre del doctor: ").strip()
    fecha_cita    = input("📅  Ingresa la fecha de la cita (ej: 5 de mayo): ").strip()
    print()
    print("⚠️  IMPORTANTE: No muevas el mouse ni uses el teclado durante el proceso.")
    print(f"   El script abrirá WhatsApp Web, esperará {ESPERA_CARGA_WEB}s,")
    print(f"   enviará con Enter y cerrará la pestaña automáticamente.\n")
    input("   Presiona Enter cuando estés listo para comenzar...")
    print()

    total    = len(df)
    enviados = 0
    fallidos = 0

    # 4. Iterar sobre cada paciente
    for idx, fila in df.iterrows():
        nombre       = str(fila.get(col_nombre, "")).strip()
        hora_raw     = fila.get(col_hora)
        especialidad = fila.get(col_especialidad)
        telefono_raw = fila.get(col_telefono, "")

        telefono_completo = preparar_telefono(telefono_raw)
        digitos           = re.sub(r"\D", "", telefono_completo)

        print(f"[{idx + 1}/{total}] {nombre} — {telefono_completo}")

        if len(digitos) < 10:
            print(f"  ⚠️  Teléfono inválido, se omite.")
            df.at[idx, col_comentarios] = "no wasap"
            fallidos += 1
            continue

        hora_str = formatear_hora(hora_raw)
        premium  = es_premium(especialidad)
        mensaje  = construir_mensaje(nombre, fecha_cita, hora_str, nombre_doctor, premium)

        # 5. Enviar
        try:
            print(f"  📤 Abriendo WhatsApp Web...")
            enviar_whatsapp(telefono_completo, mensaje)
            df.at[idx, col_comentarios] = "Wasap"
            print(f"  ✅ Mensaje enviado y pestaña cerrada.")
            enviados += 1

        except Exception as error:
            print(f"  ❌ Error: {error}")
            df.at[idx, col_comentarios] = "no wasap"
            fallidos += 1

        # 6. Pausa entre envíos
        if idx < total - 1:
            print(f"  ⏳ Pausa de {PAUSA_ENTRE_ENVIOS}s antes del siguiente...\n")
            time.sleep(PAUSA_ENTRE_ENVIOS)

    # 7. Guardar resultado
    try:
        df.to_excel(ARCHIVO_SALIDA, index=False)
        print(f"\n{'=' * 55}")
        print(f"📊 RESUMEN FINAL")
        print(f"   Total     : {total}")
        print(f"   ✅ Enviados : {enviados}")
        print(f"   ❌ Fallidos : {fallidos}")
        print(f"   💾 Guardado : '{ARCHIVO_SALIDA}'")
        print(f"{'=' * 55}")
    except Exception as e:
        print(f"\n❌ No se pudo guardar el resultado: {e}")


if __name__ == "__main__":
    main()