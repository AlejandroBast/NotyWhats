# NotyWhats

Sistema de automatización para notificaciones de citas médicas por WhatsApp, desarrollado para un caso real.

**Autor:** Alejandro Bast

---

## Descripción del proyecto

NotyWhats es un proyecto desarrollado en Python para automatizar el envío de mensajes de WhatsApp a pacientes a partir de un archivo Excel con información de agenda médica.

NotyWhats fue creado para un **caso real de uso en un entorno médico**, específicamente para apoyar el proceso de confirmación de citas de pacientes. El objetivo principal es reducir el trabajo manual del personal administrativo, disminuir errores al copiar información y agilizar la comunicación con los pacientes antes de sus citas médicas.

NotyWhats toma los datos de una agenda en formato Excel, identifica automáticamente las columnas necesarias, construye un mensaje personalizado para cada paciente y lo envía mediante WhatsApp Web. Además, registra en el mismo archivo de resultados si el mensaje fue enviado correctamente o si ocurrió algún problema.

---

## Caso real de aplicación

NotyWhats fue pensado para un escenario real en el que un centro médico necesita contactar diariamente a múltiples pacientes para recordarles información importante sobre sus citas.

En un flujo manual, una persona tendría que:

1. Abrir el archivo de agenda.
2. Leer el nombre del paciente.
3. Revisar la hora de la cita.
4. Copiar el número telefónico.
5. Abrir WhatsApp Web.
6. Escribir o pegar un mensaje.
7. Personalizar los datos de la cita.
8. Enviar el mensaje.
9. Marcar manualmente si el paciente fue contactado.

Este proceso puede ser repetitivo, lento y propenso a errores, especialmente cuando se manejan muchos pacientes en un mismo día.

Con NotyWhats, gran parte de ese proceso se automatiza. El usuario solo debe preparar el archivo Excel, iniciar sesión en WhatsApp Web, ejecutar el programa e ingresar algunos datos generales como el nombre del doctor y la fecha de la cita.

---

## Funcionalidades principales

- Lectura automática de un archivo Excel con la agenda de pacientes.
- Detección flexible de columnas, incluso si los nombres tienen mayúsculas, minúsculas o tildes.
- Normalización de números telefónicos.
- Construcción automática de mensajes personalizados.
- Envío de mensajes mediante WhatsApp Web.
- Diferenciación de mensajes según el tipo de especialidad o atención premium.
- Registro del estado del envío en una columna de comentarios.
- Generación de un archivo Excel de salida con los resultados.
- Manejo básico de errores durante la lectura, envío y guardado del archivo.
- Pausas entre envíos para evitar saturar el navegador o WhatsApp Web.

---

## Tecnologías utilizadas

Este proyecto fue desarrollado utilizando:

- Python
- Pandas
- OpenPyXL
- PyAutoGUI
- Webbrowser
- Urllib
- Expresiones regulares
- WhatsApp Web

---

## Librerías principales

### pandas

Se utiliza para leer, procesar y modificar el archivo Excel que contiene la agenda médica.

### openpyxl

Permite que pandas trabaje correctamente con archivos Excel en formato `.xlsx`.

### pyautogui

Se utiliza para simular acciones del teclado, como presionar `Enter` para enviar el mensaje y cerrar la pestaña del navegador.

### webbrowser

Permite abrir automáticamente WhatsApp Web desde Python.

### urllib.parse

Se utiliza para codificar correctamente el mensaje dentro de la URL de WhatsApp Web.

### re

Permite limpiar y validar los números telefónicos mediante expresiones regulares.

### unicodedata

Se utiliza para normalizar texto, eliminar tildes y facilitar la detección automática de columnas.

---

## Estructura general del proyecto

```text
NotyWhats/
│
├── notywhats.py
├── agendapacientes.xlsx
├── resultado_envios.xlsx
└── README.md
```

### Descripción de archivos

| Archivo | Descripción |
|---|---|
| `notywhats.py` | Script principal que ejecuta toda la automatización. |
| `agendapacientes.xlsx` | Archivo Excel de entrada con la agenda de pacientes. |
| `resultado_envios.xlsx` | Archivo generado automáticamente con el resultado de los envíos. |
| `README.md` | Documento explicativo del proyecto. |

---

## Requisitos previos

Antes de ejecutar el proyecto, es necesario contar con:

- Python instalado.
- Google Chrome, Microsoft Edge u otro navegador compatible.
- Una cuenta activa de WhatsApp.
- Sesión iniciada en WhatsApp Web.
- Archivo Excel con los datos de los pacientes.
- Conexión a internet estable.

---

## Instalación

Primero, se recomienda crear una carpeta para el proyecto y guardar allí el archivo principal del script.

Luego, instalar las dependencias necesarias con el siguiente comando:

```bash
pip install pandas openpyxl pywhatkit pyautogui
```

Aunque el script actual usa principalmente `webbrowser` y `pyautogui` para abrir WhatsApp Web y enviar los mensajes, también se incluye `pywhatkit` dentro de los requisitos porque puede ser útil para futuras versiones o adaptaciones del proyecto.

---

## Archivo de entrada

El archivo de entrada debe llamarse:

```text
agendapacientes.xlsx
```

Este archivo debe estar ubicado en la misma carpeta donde se encuentra el script:

```text
notywhats.py
```

---

## Columnas requeridas en el Excel

El programa busca automáticamente las siguientes columnas:

- Hora
- Nombre
- Teléfono
- Especialidad
- Comentarios

No es obligatorio que las columnas tengan exactamente esos nombres, ya que el script intenta detectarlas mediante palabras clave.

Por ejemplo, puede reconocer columnas como:

| Columna esperada | Posibles nombres válidos |
|---|---|
| Hora | `Hora`, `hora cita`, `HORA` |
| Nombre | `Nombre`, `nombre paciente`, `Paciente` |
| Teléfono | `Telefono`, `Teléfono`, `Tel`, `Celular` |
| Especialidad | `Especialidad`, `Tipo especialidad` |
| Comentarios | `Comentarios`, `comentario`, `Observaciones` |

El sistema normaliza los nombres de las columnas, convirtiéndolos a minúsculas y eliminando tildes. Esto hace que el archivo Excel pueda tener cierta variación en los encabezados sin que el programa falle inmediatamente.

---

## Formato esperado del Excel

Ejemplo de estructura válida:

| Hora | Nombre | Teléfono | Especialidad | Comentarios |
|---|---|---|---|---|
| 08:00 AM | Juan Pérez | 3001234567 | Medicina Interna | |
| 09:30 AM | María Gómez | 573015557777 | Premium | |
| 10:15 AM | Carlos Ruiz | 3109876543 | Medicina Interna | |

---

## Funcionamiento del programa

El flujo general del programa es el siguiente:

1. El script inicia y muestra un encabezado en consola.
2. Intenta abrir el archivo `agendapacientes.xlsx`.
3. Lee el archivo Excel usando pandas.
4. Busca automáticamente las columnas necesarias.
5. Solicita al usuario el nombre del doctor.
6. Solicita la fecha de la cita.
7. Muestra una advertencia para que el usuario no use el mouse ni el teclado durante el proceso.
8. Recorre cada fila del Excel.
9. Toma los datos de cada paciente.
10. Limpia y normaliza el número telefónico.
11. Construye un mensaje personalizado.
12. Abre WhatsApp Web con el mensaje precargado.
13. Espera unos segundos para que cargue la página.
14. Presiona `Enter` para enviar el mensaje.
15. Cierra la pestaña actual.
16. Marca el resultado en la columna de comentarios.
17. Guarda un archivo final llamado `resultado_envios.xlsx`.

---

## Personalización del mensaje

El mensaje enviado al paciente incluye:

- Nombre del paciente.
- Fecha de la cita.
- Hora de la cita.
- Nombre del doctor.
- Especialidad médica.
- Dirección del centro médico.
- Recomendación de llegada anticipada.
- Teléfono de contacto para reprogramar.
- Solicitud de confirmación de asistencia.

Ejemplo de mensaje:

```text
Juan Pérez: su cita ha sido programada para el 5 de mayo a las 08:00 AM con Dr. Ramírez, especialista en medicina interna, en el Centro Médico Medfam Aurora (Calle 12 No. 32-58, sexto piso).

📌 Por favor traer:
✔ Orden médica o remisión
✔ Historia clínica
✔ Reporte de exámenes

⏰ Se recomienda llegar 25 minutos antes para realizar el proceso de facturación.
📞 Si no puede asistir, por favor comunicarse al 6027244304 para reprogramar su cita.
✅ Si va a asistir, por favor responder con un ok para confirmar su asistencia.

Que tenga un excelente día. 😊
```

---

## Lógica para pacientes premium

El script incluye una función llamada `es_premium`, la cual revisa si la especialidad contiene la palabra `premium`.

Si el paciente es premium, el mensaje se envía sin la sección de documentos requeridos.

Si el paciente no es premium, el mensaje incluye la lista de documentos que debe llevar:

```text
📌 Por favor traer:
✔ Orden médica o remisión
✔ Historia clínica
✔ Reporte de exámenes
```

Esto permite adaptar el contenido del mensaje según el tipo de atención del paciente.

---

## Normalización de números telefónicos

El script incluye una función llamada `preparar_telefono`, encargada de limpiar y preparar los números antes de enviarlos a WhatsApp.

Esta función realiza las siguientes acciones:

- Elimina espacios innecesarios.
- Elimina caracteres que no sean números.
- Corrige números que Excel pueda leer como decimal, por ejemplo `3001234567.0`.
- Agrega el prefijo de Colombia `+57` cuando el número tiene 10 dígitos.
- Conserva números que ya vienen con indicativo internacional.
- Devuelve una cadena vacía si el número no contiene dígitos válidos.

Ejemplos:

| Número en Excel | Número procesado |
|---|---|
| `3001234567` | `+573001234567` |
| `573001234567` | `+573001234567` |
| `+573001234567` | `+573001234567` |
| `300 123 4567` | `+573001234567` |
| `3001234567.0` | `+573001234567` |

---

## Validación de teléfonos

Antes de enviar el mensaje, el script valida si el número tiene una cantidad mínima de dígitos.

Si el número tiene menos de 10 dígitos, se considera inválido y el paciente se omite.

En ese caso, en la columna de comentarios se registra:

```text
no wasap
```

Si el mensaje se envía correctamente, se registra:

```text
Wasap
```

---

## Archivo de salida

Al finalizar la ejecución, el programa genera un archivo llamado:

```text
resultado_envios.xlsx
```

Este archivo contiene los mismos datos del archivo original, pero con la columna de comentarios actualizada según el resultado del envío.

Ejemplo:

| Hora | Nombre | Teléfono | Especialidad | Comentarios |
|---|---|---|---|---|
| 08:00 AM | Juan Pérez | 3001234567 | Medicina Interna | Wasap |
| 09:30 AM | María Gómez | 573015557777 | Premium | Wasap |
| 10:15 AM | Carlos Ruiz | 12345 | Medicina Interna | no wasap |

---

## Configuración interna del script

Dentro del archivo Python se encuentran algunas variables principales que pueden modificarse según las necesidades del centro médico.

```python
ARCHIVO_ENTRADA = "agendapacientes.xlsx"
ARCHIVO_SALIDA = "resultado_envios.xlsx"
PAUSA_ENTRE_ENVIOS = 15
ESPERA_CARGA_WEB = 12

DIRECCION = "Centro Médico Medfam Aurora (Calle 12 No. 32-58, sexto piso)"
TELEFONO_CONSULTORIO = "6027244304"
```

### Descripción de variables

| Variable | Descripción |
|---|---|
| `ARCHIVO_ENTRADA` | Nombre del archivo Excel que contiene la agenda original. |
| `ARCHIVO_SALIDA` | Nombre del archivo Excel que se genera al finalizar. |
| `PAUSA_ENTRE_ENVIOS` | Tiempo de espera entre un mensaje y otro. |
| `ESPERA_CARGA_WEB` | Tiempo que el programa espera para que cargue WhatsApp Web. |
| `DIRECCION` | Dirección del centro médico incluida en el mensaje. |
| `TELEFONO_CONSULTORIO` | Número de contacto para reprogramar citas. |

---

## Cómo ejecutar el proyecto

Para ejecutar el script, abrir una terminal en la carpeta del proyecto y usar:

```bash
python notywhats.py
```

Al iniciar, el programa solicitará:

```text
Ingresa el nombre del doctor:
```

Ejemplo:

```text
Dr. Juan Ramírez
```

Luego solicitará:

```text
Ingresa la fecha de la cita:
```

Ejemplo:

```text
5 de mayo
```

Después mostrará una advertencia indicando que no se debe mover el mouse ni usar el teclado mientras el programa envía los mensajes.

Finalmente, al presionar `Enter`, iniciará el proceso de envío.

---

## Consideraciones importantes durante la ejecución

Durante el envío automático, es importante tener en cuenta lo siguiente:

- No mover el mouse.
- No usar el teclado.
- No cerrar el navegador.
- No cerrar WhatsApp Web.
- No cambiar de ventana.
- Mantener buena conexión a internet.
- Tener la sesión de WhatsApp Web activa.
- Verificar que los números telefónicos estén bien registrados.
- Revisar el archivo de salida al finalizar.

NotyWhats usa automatización visual mediante `pyautogui`, por lo que depende de que la ventana del navegador responda correctamente.

---

## Mensajes en consola

Durante la ejecución, el programa muestra información como:

```text
[1/20] Juan Pérez — +573001234567
  📤 Abriendo WhatsApp Web...
  ⏳ Esperando 12s para que cargue WhatsApp Web...
  ✅ Mensaje enviado y pestaña cerrada.
  ⏳ Pausa de 15s antes del siguiente...
```

Al finalizar, muestra un resumen:

```text
=======================================================
📊 RESUMEN FINAL
   Total      : 20
   Enviados   : 18
   Fallidos   : 2
   Guardado   : 'resultado_envios.xlsx'
=======================================================
```

---

## Manejo de errores

El programa contempla varios posibles errores:

### Archivo no encontrado

Si no existe el archivo `agendapacientes.xlsx`, se muestra:

```text
No se encontró 'agendapacientes.xlsx'.
Asegúrate de que esté en la misma carpeta que este script.
```

### Columnas faltantes

Si no se encuentran columnas importantes, el programa indica cuáles faltan y muestra las columnas disponibles en el archivo.

### Teléfono inválido

Si el número telefónico no cumple con la longitud mínima esperada, el paciente se omite y se registra como:

```text
no wasap
```

### Error durante el envío

Si ocurre un error al abrir WhatsApp Web, presionar Enter o cerrar la pestaña, el programa captura la excepción, muestra el error en consola y marca el envío como fallido.

### Error al guardar el archivo

Si no se puede guardar el archivo de salida, por ejemplo porque está abierto en Excel, se muestra un mensaje indicando que no fue posible guardar el resultado.

---

## Limitaciones del proyecto

Aunque NotyWhats es funcional para un caso real, tiene algunas limitaciones importantes:

- Depende de WhatsApp Web.
- Requiere que la sesión de WhatsApp esté iniciada.
- No verifica si el mensaje fue leído por el paciente.
- No confirma de forma avanzada si WhatsApp realmente envió el mensaje.
- Puede fallar si la conexión es lenta y WhatsApp Web tarda más de lo esperado.
- Puede fallar si el usuario mueve el mouse o usa el teclado durante la ejecución.
- No utiliza la API oficial de WhatsApp Business.
- No gestiona respuestas automáticas de los pacientes.
- No incluye interfaz gráfica.
- No incluye base de datos.
- No permite programar envíos para una hora específica.

---

## Posibles mejoras futuras

Algunas mejoras que podrían implementarse en futuras versiones son:

- Crear una interfaz gráfica para usuarios no técnicos.
- Permitir seleccionar el archivo Excel desde una ventana.
- Validar números telefónicos con mayor precisión.
- Agregar soporte para múltiples países.
- Implementar logs detallados en archivo `.txt`.
- Generar reportes de envío más completos.
- Agregar una vista previa del mensaje antes de enviarlo.
- Permitir editar la plantilla del mensaje sin modificar el código.
- Integrar una base de datos para histórico de pacientes contactados.
- Usar la API oficial de WhatsApp Business.
- Implementar confirmación real del estado del mensaje.
- Agregar control para pausar, continuar o cancelar el proceso.
- Crear una versión web del sistema.
- Agregar autenticación de usuarios.
- Permitir múltiples plantillas según especialidad médica.

---

## Buenas prácticas recomendadas

Para usar correctamente el proyecto se recomienda:

1. Hacer una copia del archivo Excel original antes de ejecutar el programa.
2. Verificar que los números telefónicos estén actualizados.
3. Revisar que el archivo tenga todas las columnas necesarias.
4. Cerrar archivos Excel abiertos antes de ejecutar el script.
5. Probar primero con pocos pacientes.
6. Asegurarse de que WhatsApp Web esté funcionando.
7. No usar el equipo mientras el programa está enviando mensajes.
8. Revisar el archivo `resultado_envios.xlsx` al finalizar.
9. Ajustar los tiempos de espera si la conexión es lenta.
10. No usar el sistema para envíos no autorizados o mensajes masivos no consentidos.

---

## Importancia del proyecto

NotyWhats demuestra cómo la automatización puede resolver una necesidad real dentro de un proceso administrativo en salud.

En centros médicos, clínicas o consultorios, la confirmación de citas es una tarea frecuente y necesaria. Sin embargo, cuando se realiza manualmente, puede consumir mucho tiempo del personal administrativo.

Con este sistema, el proceso se vuelve más rápido, organizado y trazable. Además, permite mantener un registro claro de qué pacientes fueron contactados correctamente y cuáles no pudieron recibir el mensaje.

---

## Consideraciones éticas y de privacidad

Debido a que este proyecto trabaja con datos de pacientes, es importante manejar la información con responsabilidad.

Se recomienda:

- No compartir el archivo Excel con personas no autorizadas.
- No subir datos reales de pacientes a repositorios públicos.
- No incluir información médica sensible innecesaria en los mensajes.
- Usar el proyecto únicamente con pacientes que hayan autorizado comunicación por WhatsApp.
- Proteger el computador donde se ejecuta el sistema.
- Eliminar archivos temporales cuando ya no sean necesarios.
- Cumplir con las normas de protección de datos aplicables.

NotyWhats debe utilizarse únicamente para fines legítimos de comunicación médica y administrativa.

---

## Seguridad de la información

El archivo Excel puede contener datos personales como nombres, teléfonos y horarios de citas. Por esa razón, se recomienda que el archivo `agendapacientes.xlsx` no sea subido a GitHub ni compartido públicamente.

Una buena práctica es agregarlo al archivo `.gitignore`:

```gitignore
agendapacientes.xlsx
resultado_envios.xlsx
```

De esta manera, se evita publicar información sensible por accidente.

---

## Ejemplo de `.gitignore`

```gitignore
# Archivos de pacientes
agendapacientes.xlsx
resultado_envios.xlsx

# Archivos temporales de Excel
~$*.xlsx

# Entornos virtuales
venv/
.env/

# Caché de Python
__pycache__/
*.pyc

# Archivos del sistema
.DS_Store
Thumbs.db
```

---

## Méritos y autoría

Este proyecto fue realizado por **Alejandro Bast** como una solución práctica de automatización para un caso real de gestión de citas médicas y comunicación con pacientes mediante WhatsApp.

El desarrollo busca demostrar la aplicación de Python en un contexto operativo real, donde la automatización permite reducir carga administrativa, mejorar la trazabilidad del proceso y apoyar al personal encargado de confirmar citas.

---

## Estado del proyecto

NotyWhats se encuentra en una versión funcional inicial.

Actualmente permite:

- Leer pacientes desde Excel.
- Generar mensajes personalizados.
- Enviar mensajes por WhatsApp Web.
- Registrar resultados en un archivo Excel.

Futuras versiones podrían incluir mejoras en interfaz, seguridad, validación y trazabilidad.

---

## Licencia

NotyWhats puede ser utilizado con fines educativos, administrativos o de mejora de procesos internos.

Si se usa en un entorno real con datos de pacientes, se debe garantizar el cumplimiento de las políticas internas de privacidad y las leyes de protección de datos correspondientes.

---

## Conclusión

NotyWhats automatiza una tarea administrativa repetitiva y necesaria dentro de un entorno médico real: el envío de recordatorios y confirmaciones de citas por WhatsApp.

Gracias al uso de Python, pandas y automatización de navegador, el sistema permite ahorrar tiempo, reducir errores manuales y mejorar la organización del proceso de contacto con pacientes.

Es una solución práctica, sencilla y adaptable para centros médicos, consultorios o equipos administrativos que necesiten optimizar la comunicación con sus pacientes.
