# NotyWhats v2

App **web local** para enviar recordatorios de citas médicas por WhatsApp desde un Excel, con
gestión completa de pacientes (CRUD), envío individual o masivo, y confirmación real de envío.

**Autor:** Alejandro Bast

---

## Qué cambió respecto a la v1

La v1 era un script Python (`legacy/envio_whatsapp_pacientes.py`) que abría WhatsApp Web y simulaba
la tecla `Enter` con `pyautogui`. Funcionaba, pero:

- **Secuestraba la computadora**: no se podía tocar mouse ni teclado durante ~10 minutos.
- **Esperas fijas y frágiles**: si WhatsApp Web tardaba en cargar, marcaba como "enviado" algo que
  nunca salió.
- Sin interfaz, sin base de datos, sin poder revisar/editar la lista.

La **v2** resuelve todo eso:

| v1 (script) | v2 (app web) |
|---|---|
| `pyautogui` (Enter a ciegas) | `whatsapp-web.js` (envío programático + confirmación real) |
| Bloquea la PC | Corre **headless en segundo plano** — la PC queda libre |
| Consola + editar código | **Interfaz web** con login, tabla y CRUD de pacientes |
| Todo o nada | Enviar **uno por uno** o **todos**, con progreso en vivo |
| Sin persistencia | Base de datos **SQLite** local |
| Doctor/fecha por `input()` | Se toman por fila del Excel (o se editan en la tabla) |
| Mensaje fijo en el código | **Plantilla editable** con vista previa |

---

## Requisitos

- [Node.js](https://nodejs.org) 18 o superior.
- Una cuenta de WhatsApp (se vincula escaneando un QR, como WhatsApp Web).
- Windows, macOS o Linux.

> En el primer `npm install` se descarga un Chromium (~150 MB) que usa `whatsapp-web.js`.

---

## Instalación

```bash
npm install
cp .env.example .env    # en Windows PowerShell: copy .env.example .env
```

Edita `.env` y cambia `SESSION_SECRET` por una cadena larga y aleatoria.

---

## Cómo ejecutar

```bash
npm run build   # compila la interfaz web
npm start       # levanta el servidor
```

Luego abre **http://localhost:3000** en el navegador.

Para desarrollo (recarga automática de servidor y web):

```bash
npm run dev
```

(La web de desarrollo queda en http://localhost:5173 y proxya la API al servidor en el 3000.)

---

## Uso

1. **Primer ingreso:** crea el usuario administrador (usuario + contraseña).
2. **Vincular WhatsApp** (pestaña *WhatsApp*): pulsa *Vincular*, escanea el QR con
   tu teléfono (WhatsApp → Dispositivos vinculados → Vincular un dispositivo). La sesión queda
   guardada; no hay que repetirlo salvo que la cierres.
3. **Subir Excel** (pestaña *Pacientes* → *Subir Excel*): cada Excel que subes crea una **agenda**,
   que aparece como una **pestaña** propia. Puedes subir varias (una por día/consultorio). Detecta
   las columnas automáticamente, normaliza los teléfonos y marca en rojo los inválidos.
4. **Editar** cualquier campo en la tabla, agregar pacientes manualmente o eliminarlos. Cada pestaña
   tiene una **×** para eliminar esa agenda completa.
5. **Plantilla** (pestaña *Plantilla*): edita el mensaje con variables y ve la vista previa. Los
   pacientes *premium* reciben el mensaje sin el bloque de documentos.
6. **Enviar:** botón *Enviar* por fila (individual) o *Enviar a todos* (envía los pendientes de la
   agenda/pestaña activa, con progreso en vivo). Mientras se envía, **puedes seguir usando la PC**.
7. **Exportar todo:** descarga **un solo Excel** con **una hoja por agenda** (cada hoja con su título
   de fecha + doctor y el estado de cada envío en la columna *Comentarios*).

---

## Estados de envío

Cada paciente tiene un estado que se ve en la tabla (badge de color) y en el Excel exportado:

| Estado | Significado |
|---|---|
| **pendiente** | Número válido, aún no se le ha enviado. |
| **wasap** | Se le envió el mensaje de WhatsApp correctamente. |
| **no wasap** | El número es válido pero **no tiene cuenta** de WhatsApp. |
| **no num** | El número es **inválido** (dígitos de más o de menos). |
| **error** | Error inesperado al enviar (p. ej. se cayó la sesión); se reintenta en el próximo envío masivo. |

Los `no num` se detectan desde la importación. Si corriges un número en la tabla, el estado se
recalcula automáticamente. El *Enviar a todos* solo procesa los `pendiente` y `error` con número
válido (no reintenta los `wasap`, `no wasap` ni `no num`).

## Columnas del Excel

Se detectan por palabra clave (no importan mayúsculas ni tildes). Ejemplo del formato real:
`Código de cita`, `Médico`, `Fecha`, `Hora`, `Nombre`, `Identificación`, `Email`, `Teléfono 1`,
`Teléfono 2`, `Especialidad`, `Estado`, `Comentarios`, `Categoría`, `Tipo de Atención`.

Campos usados para el envío: **Nombre**, **Teléfono 1** (con respaldo en *Teléfono 2*), **Fecha**,
**Hora**, **Médico** y **Especialidad** (para detectar *premium*).

---

## Variables de la plantilla

`{nombre}` · `{fecha}` · `{hora}` · `{doctor}` · `{direccion}` · `{telefono_consultorio}` ·
`{bloque_documentos}` (se incluye solo para pacientes NO premium).

---

## Solución de problemas

**La vinculación se queda en "Iniciando…" / "cargando" y no aparece el QR.**
Casi siempre es porque quedó un Chromium anterior sin cerrar que bloquea el perfil. La app ya lo
maneja sola: espera hasta 90 s, corta y te deja reintentar (botón **Reiniciar conexión**), y al
arrancar limpia los archivos de bloqueo. Si aun así persiste:

1. Cierra el servidor con **Ctrl+C** (se apaga de forma ordenada y cierra Chromium).
2. Si quedaron procesos `chrome.exe`, ciérralos desde el Administrador de tareas.
3. Como último recurso, borra la carpeta `.wwebjs_auth/` y vuelve a vincular escaneando el QR.

> Importante: cierra el servidor con **Ctrl+C**, no cerrando la ventana de golpe, para que Chromium
> se cierre bien y no bloquee el siguiente arranque.

---

## Normalización de teléfonos (Colombia)

Portada tal cual del script original: quita `.0` de Excel, deja solo dígitos, antepone `+57` a los
números de 10 dígitos, conserva los internacionales y marca como inválido lo que tenga < 10 dígitos.

| En el Excel | Procesado |
|---|---|
| `3001234567` | `+573001234567` |
| `573001234567` | `+573001234567` |
| `300 123 4567` | `+573001234567` |
| `12345` | inválido (no se envía) |

---

## Estructura del proyecto

```
NotyWhats/
├── server/            # Backend Fastify + TypeScript
│   ├── index.ts       # servidor y montaje de rutas
│   ├── db.ts          # SQLite + settings por defecto
│   ├── whatsapp.ts    # cliente whatsapp-web.js (QR, envío, confirmación)
│   ├── excel.ts       # importar/exportar Excel
│   ├── phone.ts       # normalización de teléfonos
│   ├── columns.ts     # auto-detección de columnas
│   ├── message.ts     # plantilla + lógica premium
│   ├── auth.ts        # login, sesiones (bcryptjs + cookie)
│   └── routes/        # auth, patients, whatsapp, send, settings
├── web/               # Frontend React + Vite
│   └── src/           # pages/ y components/
├── legacy/            # script Python v1 (referencia)
└── data/              # base de datos SQLite (se crea sola; ignorada por git)
```

---

## Privacidad y consideraciones

- Los datos de pacientes viven **solo en el SQLite local** (`data/`), ignorado por git. No subas
  Excels con datos reales al repositorio.
- `whatsapp-web.js` **no es la API oficial** de WhatsApp (va contra sus Términos). Es adecuado para
  el volumen de recordatorios consentidos de una consulta (~20/día); un uso masivo o de spam puede
  hacer que WhatsApp bloquee el número. Úsalo solo con pacientes que autorizaron el contacto.
- La sesión de WhatsApp se guarda en `.wwebjs_auth/` (ignorado por git).

---

## Licencia

MIT. Si se usa con datos reales de pacientes, debe cumplir las leyes de protección de datos
aplicables.
