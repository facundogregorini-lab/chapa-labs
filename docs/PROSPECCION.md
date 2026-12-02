# Prospección (`/prospecting`)

**Conexión del WhatsApp de Turnia (24/11/2026):** «Audios y mensajes» solo consulta el estado del emisor. No reinicia ni desvincula sesiones ni ofrece QR. Un `FAILED` requiere revisar primero el aviso de WhatsApp Business en el teléfono; no implica por sí solo que haya vencido una vinculación. La API de Turnia también rechaza las solicitudes antiguas de reconexión.

Actualizado: 03/11/2026. La operación comercial de Turnia y habita. en un solo panel: un **panel base** con el motor, la forma de medir y la interfaz, y encima **un panel por unidad** con su ICP, su propuesta de valor, sus plantillas y su cadencia. Una mejora al panel base llega a las dos; lo propio de cada una vive en `prospecting/units.js`.

- `/prospecting`: resumen de todas las unidades (embudos lado a lado, contactos por día, lo que pasa en el producto).
- `/prospecting/turnia` y `/prospecting/habita`: **Hoy** (cola del día), **Embudo**, **Cuentas**, **Mensajes** y **Playbook**.
- `/prospecting?ejemplo=1`: recorrido con cuentas ficticias. No lee ni escribe ninguna planilla.

## Cómo está armado

| Archivo | Qué hace |
| --- | --- |
| `prospecting/core.js` | El motor, igual en el navegador y en el servidor: lee las columnas de cualquier planilla, traduce los estados a etapas comunes, calcula el embudo, la cola del día y la respuesta por plantilla, y aplica cada acción (qué cambia en la fila y qué se anota en Actividad). |
| `prospecting/units.js` | Turnia y habita.: ICP, propuesta, reglas, objeciones, nombres de las etapas, plantillas, cadencia, meta diaria, quién entra en la cola y qué métricas del producto siguen al embudo. |
| `prospecting/app.js`, `index.html`, `glass.css`, `glass.js` | La interfaz. |
| `api/prospecting.js` | Una sola función (Vercel Hobby permite 12): sesión, lectura y escritura de la planilla. |
| `api/_google.js`, `api/_session.js` | Google Sheets por API REST con una cuenta de servicio (JWT firmado con `node:crypto`, sin dependencias) y la cookie de sesión. |
| `tests/` | `npm test`: el motor y la función con una planilla simulada. |

### Lo mejor de cada panel

| De Turnia | De habita. |
| --- | --- |
| Cola «Para hoy» en bloques (conversaciones, esperan la demo, seguimientos, nuevos hasta la meta), plegables y recordados | Abrir el canal no es enviar: el contacto cuenta cuando se confirma que salió |
| Saludo primero y sin link; tres mensajes como máximo; el seguimiento se agenda solo en días hábiles | Medición por cohorte del primer contacto, ventana de 7 días, «en observación» y «muestra chica» con n<30 |
| Quien abrió o probó su demo sube en los seguimientos; «después de probar la demo» reemplaza al seguimiento | Respuesta por plantilla con atribución al último toque dentro de la ventana, sin ganadora automática |
| Deshacer el último contacto; «Pidió no recibir más» lo saca para siempre | Historial que no se borra (Actividad es solo agregar; deshacer deja un evento nuevo), evidencia en cada resultado |
| Guion de llamada, Instagram sin link, búsqueda de Instagram y Google desde la ficha | Desglose por SDR, campaña, zona, canal y prioridad; contactos «por revisar» no entran en la cola |

### Cómo se mide (igual en todas las unidades)

Las etapas son las mismas para todas (`por_contactar`, `saludado`, `contactado`, `respondio`, `interesado`, `reunion`, `cliente`, y cerradas `perdido`, `invalido`, `baja`); cada unidad las nombra a su manera («Demo enviada» en Turnia, «Enviado» en habita.). Por eso se pueden sumar en el resumen general.

- **Prospectados**: toda la base filtrada; no depende del período. En Turnia no cuentan los fijos que no respondieron (no tienen WhatsApp), como en su panel.
- **Contactados**: cohorte de primer contacto dentro del período.
- **Respondieron, Interesados, Reunión o demo, Clientes**: cada etapa incluye a las siguientes. Las fechas de cada hito quedan en su columna, así que una cuenta perdida después de responder sigue contando como que respondió.
- **Abrió o probó la demo**: señal aparte, nunca interés.

### Agregar y desagregar

- **Arriba**: `/prospecting` suma las dos unidades con las mismas definiciones y muestra, para cada una, lo que pasa después del contacto desde su `/api/metricas` (Turnia: demos de Sofi, pedidos de demo, clínicas activas y turnos; habita.: demos publicadas, inmobiliarias vinculadas, activadas e ingresos). La web y el producto siguen en el tablero (`/#turnia`, `/#amobla-ia`).
- **Abajo**: en el Embudo de cada unidad, tocar una fila de «Por segmento» filtra todo el panel por ese valor (zona, SDR, prioridad…); tocar una etapa del embudo lleva a esas cuentas; tocar una cuenta abre su ficha.
- El período (histórico, 7 días, 30 días, este mes) aplica al embudo, a los desgloses y a `/api/metricas`.

## habita. · Inmobiliarias (`?vista=inmobiliarias`)

La lista «Inmobiliarias» que armó Facu en el panel de habita. (`/admin/inmobiliarias`), tal cual, dentro de `/prospecting/habita`:

- **Funnel de demos**: siete pasos (creadas → enviadas → con visita → con interacción → cuenta creada → cuenta con interacción → suscripciones), cada barra partida en verde (pasaron al siguiente) y naranja (se quedaron); tocar una parte filtra la lista (`paso`, `quedo=1`). Período por fecha de creación de la demo (Hoy, 7 días, 30 días, Este mes, Todo o Desde/Hasta). Las inmobiliarias de prueba (QA) no cuentan.
- **Pestañas** por etapa comercial (Prospectos, Contactadas, Demo enviada, Interactuaron, Con panel, Clientes) y «Con demo creada», búsqueda, filtros (cuenta habita, lead score, última actividad), orden por lead score o actividad y páginas de 50. Los filtros quedan en la URL con los mismos nombres que allá.
- **Cada fila**: portada, estado comercial, demo (Creada/Enviada se cambia a mano; lo demás se marca solo), cuenta, propiedades, lead score y última actividad; acciones: WhatsApp con «¡Buenas!», copiar el link de la Demo (con código de reclamo si no tiene cuenta) y el del Panel, Ver (su ficha en habita.) y «⋯» (nueva propiedad, editar, enlaces, cuenta y créditos).
- Cuentas reclamadas para revisar y «Recalcular lead scores».

Las reglas son las de su código, copiadas sin cambios en `prospecting/agencies.js` (de `commercial.ts` y `demo-funnel.ts`); las filas las calcula habita. y llegan por `GET /api/prospeccion?vista=inmobiliarias`. Las acciones van por la misma ruta (ver `docs/PROSPECCION.md` de amoblaia). Si Facu cambia una regla allá, hay que copiarla acá.

## Turnia · Rubro y SDR en la cola y en Prospectos (02/12/2026)

Axel sumó a la base de Turnia unos 100 prospectos nuevos, entre odontólogos y clínicas o centros estéticos. Como ya están en la base de Turnia, entran solos a su cola y a la pestaña Prospectos: no hay que importar nada aparte. Arriba de la **Cola de ejecución** (debajo de «Quién ejecuta» y el período) y en **Prospectos** hay dos selectores, y la elección se mantiene entre las dos pestañas:

- **Rubro:** Todos · Odontólogos · Clínicas estéticas. Sale de la columna de rubro de la cuenta (Rubro, Segmento, Especialidad, Tipo, Vertical o Categoría). Si la cuenta no la tiene, sale de la lista, la fuente o el nombre. Lo dental tiene prioridad: «Estética dental» cuenta como odontólogo. Si no hay ningún dato, la cuenta queda como Odontólogos (`turnia.rubroOf` en `units.js`).
- **SDR:** Todos · Axel · Facundo (y «Sin SDR» solo si hay alguno). Es quien prospectó la cuenta, según su columna SDR, Responsable, «Creado por» o «Prospectó». No es lo mismo que «Quién ejecuta», que depende del responsable de la tarea (`turnia.sdrOf`).
- Los dos filtran la lista, las tarjetas de etapas, los períodos y «Ejecutar siguiente», y cada opción muestra cuántos hay. En Prospectos se suman las columnas Rubro y SDR, y el Embudo puede cortarse por Rubro en «Por segmento».
- Si la cola de Turnia ya manda `rubro`/`segment` y `sdr` en cada tarea, se usan esos valores. Si no, se toman de su cuenta (`?vista=filas`), que el panel trae una vez en segundo plano.
- habita. no lo necesita, porque su base tiene un solo rubro (inmobiliarias).
- **Prospectos de Turnia muestra toda la base (02/12/2026, segunda parte):** antes, la pestaña listaba solo las cuentas que ya tenían una tarea en la cola de Turnia. Turnia suma a la cola de a poco los que nunca se contactaron, así que de los prospectos nuevos de Axel se veía uno solo. Ahora lista todas las cuentas de su base (`?vista=filas`), con Rubro, SDR, zona, lista y etapa. La columna «En la cola» dice si la cuenta está lista, programada o bloqueada (y por qué), o si «Todavía no entró». Filtros: Rubro, SDR, estado (Sin contactar · En la cola · Fuera de la cola) y búsqueda. Al tocar una fila se abre su tarea, si la tiene, o su ficha (`fuTurniaProspectos` en `app.js`).

## Turnia · Odontólogos (`?vista=odontologos`)

La misma vista de Facu, para Turnia, armada con sus cuentas (no hace falta nada nuevo en Turnia):

- **Embudo de su demo** (`/p/<código>`), los mismos seis pasos y definiciones que el «Embudo contra la meta» (se calculan con las mismas funciones, `targets` de `units.js`, y un test lo verifica): saludos enviados → demos enviadas → abrieron la demo → hablaron con Sofi → llamada agendada → Clientes Fundadores, en barras partidas que filtran la lista. El período es por el primer contacto (la misma cohorte). Los fijos sin respuesta no cuentan.
- **La demo, por versión** (Turnia → Embudo, 08/11): el 07/11 la demo personal pasó a una sola pantalla y se sacó el botón «Probar la demo». La tarjeta compara las dos versiones (`demoVersions` en `units.js`, `C.demoVersions` en `core.js`).
  - **A:** con «Probar la demo», hasta el 07/11 a las 12:30.
  - **B:** la pantalla única con la esfera, desde ese momento.
  - **Qué compara:** abrieron → empezaron → hablaron con Sofi. Lo que vale es **abrieron → hablaron**, porque «empezaron» (tocar «Probar la demo» o la esfera) no significa lo mismo en las dos.
  - **Cómo asigna:** cada persona va a la versión de su primera apertura.
  - **El corte:** es el de turniasalud `src/lib/demo-version.ts`. Si cambia, cambiar los dos.
  - **El resto:** en Turnia, `EMBUDO.md` → «Las dos versiones de la demo personal», y el tablero «Turnia · Prospección» de PostHog.
- **Etapas**: por contactar, saludado, demo enviada, interactuó (abrió, probó, habló con Sofi o respondió), llamada agendada, cliente y cerrado.
- **Cada fila**: estado, demo (Armada → «Enviada» registra el saludo, si faltaba, y la demo, como el registro en lote), teléfono, mensajes (de 3) y última actividad. Acciones: WhatsApp (abre el mensaje que le toca y después pregunta si salió, como en Hoy), copiar su demo, su ficha y «⋯».

- **Lista y Google Ads (08/11):** la planilla de Turnia no tiene columna «Lista», así que se toma de «Fuente» cuando empieza con «Lista N» (desde la lista 4, la de los alrededores de Mar del Plata: «Lista 4 · Google Maps (08/11)»). Así se puede cortar por lista en «Por segmento» y buscarla («lista 4»). Si en «Señales» dice «Google Ads» o «anuncios en Instagram y Facebook» (paga anuncios: lo más caliente), lleva la marca **Google Ads** o **Meta Ads** en la cola, en la tabla de cuentas, en la ficha y en Odontólogos, y entre los nuevos de igual prioridad va primero. En Odontólogos la búsqueda encuentra también por zona, por lista, por «google ads», «meta ads» o «ads» (los dos).
- **Teléfono y audio (06/11):** la columna «Zona» pasó a ser «Teléfono» (la zona queda al pasar el mouse). En «Mensajes», «🎤 Audio» registra con un toque que le mandaste un audio desde el celular: cuenta como mensaje, salvo que ese día ya haya salido uno, y queda la fecha en «Audio enviado» de la planilla de Turnia (🎤 ✓). Si fue por error, tocar 🎤 ✓ lo desmarca: Turnia borra la marca y, si ese audio había sumado un mensaje, lo descuenta. No aparece si no tiene WhatsApp, ni con los tres mensajes usados salvo que el último haya salido ese mismo día (el audio acompaña a ese mensaje). La búsqueda encuentra también por teléfono: alcanza con los últimos 4 números (desde 3 cifras, sin importar espacios ni guiones). La columna «Cuenta Turnia» se sacó para que la tabla respire: si es cliente lo dice el estado, y la cuenta (creada / activa) se sigue filtrando en «Filtrar» y se ve en la ficha.

**Audios y mensajes (todas las etapas, 09/11).** El botón «🎤 Audios y mensajes» de Odontólogos ya no es solo para el seguimiento: las etapas van del principio al final del embudo. **Por saludar** (nadie le escribió todavía; un número compartido aparece una vez) manda el primer mensaje, solo texto y sin link, por ejemplo «¡Buenas! ¿Es el consultorio de {destinatario}?»: no hace falta confirmar la línea y, al salir, el chat queda confirmado en esa línea para lo que sigue. **Saludados** (falta la demo) manda la presentación, que tiene que llevar `{link}`. Después siguen las tres de siempre (no abrieron, abrieron sin hablar con Sofi, hablaron con Sofi). En todas menos el saludo podés elegir un audio o «Sin audio · solo texto». Sin audio y con el cuadro vacío, a cada uno le sale el mensaje del panel de Turnia que le toca (a la persona o a la recepción). El texto de cada etapa queda guardado en tu navegador. Cada envío cuenta en el embudo como el saludo o como uno de los tres mensajes, y el cupo diario es uno solo para audios y mensajes.

**La secuencia a la recepción (09/11, más tarde).** Los teléfonos de Turnia son los de los consultorios: todos los mensajes le hablan a la recepción (no hay versión «a la persona») y las etapas de «Audios y mensajes» son los pasos de la secuencia:
- **Paso 1 · Por saludar:** «Buenas! Hablo con la recepción de {destinatario}?». Solo texto, sin link.
- **Paso 2 · Respondieron el saludo:** el gancho que pide permiso para pasar el link («¿Te paso el link por acá y la probás 20 segundos como paciente…?»). Solo texto, sin link, y no cuenta como uno de los tres mensajes.
- **Paso 3 · Respondieron el Paso 2:** «Acá tenés: {link}…» y que se lo reenvíe a los doctores. Es el primero de los tres.
- **Seguimiento 1 · 24 h sin responder el Paso 2:** el link directo igual. También es el primero de los tres.
- **Seguimientos 2 y 3** (no abrieron, abrieron sin hablar con Sofi, hablaron con Sofi): el 2, al día siguiente del link, como audio de unos 12 segundos; el 3, a las 48-72 h, son **dos mensajes**: el segundo, solo, listo para que la recepción lo reenvíe a los doctores («Hola Doc! Nos armaron esta prueba gratis…»). Solo aparece quien no respondió después de nuestro último mensaje y no recibió nada hoy.

Quién respondió lo dice la lectura de WhatsApp (a las 8, o con **«Leer las respuestas ahora»**, que aparece en las etapas que dependen de eso, con el mínimo de 10 minutos de siempre) o lo que se marcó a mano en Turnia. En un texto, una línea con `---` separa dos mensajes: salen uno después del otro. Los textos de fábrica salen de Turnia (Panel → Prospección → Mensajes); `units.js` tiene una copia para cuando su API no responde. En «Enviar» (uno por vez), el Seguimiento 3 abre el chat con el primer mensaje y deja copiar el segundo; después del Paso 2, el Seguimiento 1 no aparece hasta las 24 horas. Turnia suma a sus filas «Paso 2 enviado» y «Última respuesta» (`permissionSent` y `lastReply` en `core.js`).

**«Respondieron el saludo» en los dos embudos (09/11).** El «Embudo contra la meta» y el «Funnel de demos» de Odontólogos suman un paso entre «Saludos enviados» y «Demos enviadas»: **Respondieron el saludo** (contestaron el Paso 1: «Última respuesta» después del saludo, estado «Respondió» o el Paso 2 enviado; `respondedGreeting` en `units.js`). Como en el resto, quien llegó más lejos también cuenta: hasta el 09/11 la demo salía sin esperar respuesta, así que con «Todo» casi todos los que recibieron la demo figuran como que respondieron; la secuencia nueva se ve filtrando desde el 09/11. Metas de fábrica: 20 % de los saludos responde y al 75 % le llega la demo (las demos siguen siendo el 15 % de los saludos); se cambian en «Editar metas». En el funnel, la parte naranja de «Saludos» (no respondieron) no abre envíos: la secuencia no les escribe más. La de «Respondieron» abre el Paso 2.

**Desde el funnel (09/11).** En «Funnel de demos» de Odontólogos, tocar la parte naranja de una barra (los que se quedaron en ese paso) muestra «✉ Enviar mensaje o audio a los N que…». El botón abre «Audios y mensajes» con esa etapa ya elegida: esperan la demo → Paso 2 (quienes respondieron el saludo; desde ahí se elige el Paso 3 o el Seguimiento 1), no la abrieron, la abrieron sin hablar con Sofi y hablaron con Sofi. Lo mismo pasa con las pestañas «Por contactar» (el saludo) y «Cerrados» (el pedido de feedback). La cantidad del funnel incluye a todos; la lista que arma Turnia deja solo a quienes se les puede escribir (celular, sin baja, con mensajes disponibles) y no usa el filtro de fechas.

**Quienes dijeron que no (09/11).** Etapa «Feedback de no interesados»: los que están en «No le interesa» y los que siguen en «Respondió» pero contestaron un «no, gracias» o parecido (lo detecta la lectura diaria de WhatsApp; se ve su respuesta en la lista). Sale una vez, solo texto: «Gracias por contestarme. No te escribo más. Si me decís en una línea por qué no te sirve, me ayudás un montón.» Es el mensaje `whatsapp_feedback` de Turnia (Mensajes y metas): con el cuadro vacío sale ese, y se edita como los demás. No cuenta como uno de los tres mensajes y deja a la persona en «No le interesa».

**Mandar audios.** Desde Odontólogos, autorizá con tu sesión administradora de Turnia. Elegí o grabá un audio para cada etapa y probalo primero con «Mandarme una prueba». La elección queda en tu navegador, y Turnia guarda el audio en formato de nota de voz de WhatsApp. Seleccioná a quienes ya les escribiste desde el número que muestra el panel. «Buscar sus chats en el WhatsApp …» lee los chats de esa línea en WAHA y marca «Desde …» a cada odontólogo que ya tiene un chat ahí (no manda nada); el resto se confirma a mano con su botón de línea. Turnia aplica el cupo y registra los envíos en el embudo. El botón 🎤 Audio de cada fila sigue siendo el registro de un audio enviado a mano. En «Reglas de envío» se editan el cupo diario compartido, los contactos por tanda y las pausas mínima y máxima. Los ajustes se guardan en Turnia y se recuperan en ambos paneles. El cupo inicial es 20 y puede aumentarse. La tanda inicial es de 5 y las pausas iniciales van de 3 a 6 minutos. El horario permitido se muestra en hora de Buenos Aires.

Las etapas y los pasos están en `prospecting/agencies.js` (`TURNIA`), junto a los de habita. (`HABITA`).

## Responder (`?vista=responder`, 09/11)

La bandeja de quienes escribieron último, en las dos unidades. **Enviar** trabaja una cola en orden; **Responder** no. Las respuestas llegan cuando llegan y cada una necesita un texto distinto, así que se atienden en cualquier orden. Con esto, contestar la bandeja deja de ser cruzar el panel contra WhatsApp Web contacto por contacto.

- **Quiénes aparecen:** todos los que escribieron último. No aparecen los que pidieron la baja, no tienen WhatsApp, son clientes o dijeron que no y ya están cerrados.
  - **Turnia:** sale de la lectura de WhatsApp (`whatsappInbox` de `?vista=filas`: lo último que escribió cada uno en cada línea, nuestro último mensaje y quién escribió último) y de las respuestas cargadas a mano. La línea que no se lee aparece como «Sin texto».
  - **habita.:** salen las respuestas abiertas de su bandeja de Follow-up (las registra su extensión o el equipo).
- **Cada fila muestra:**
  - nombre, teléfono con 549 y la línea (0022 / 5483);
  - etapa, mensajes usados (x/3) y cuándo escribió;
  - **su último mensaje, textual**;
  - la **respuesta sugerida ya armada**, con «Copiar», «Abrir chat», «Ya lo mandé» (dos toques) y «Derivó a otro número».
  - En «Respuesta» se puede elegir otra.
- **La respuesta sugerida** (`replyPlan` en `core.js`, las respuestas en `units.js` → `replies`):
  - **Turnia, antes del link**, manda la secuencia:
    - el Paso 2;
    - su variante `whatsapp_permiso_turno` si creyeron que era un paciente («¿es por un turno?»);
    - el Paso 3 si respondieron el Paso 2;
    - el feedback si dijeron que no (después queda «No le interesa»).
  - **Turnia, después del link**, la respuesta depende de lo que escribieron: precio, ya tienen secretaria, usan otra agenda, encontró un error, más adelante, le gustó, derivación o general.
  - **habita.:** igual. «Ya lo mandé» cierra la respuesta en su bandeja con la clasificación (`pregunta_precios`, `interesado`, `rechazo`, `derivo`…).
- **Qué registra «Ya lo mandé» (Turnia):**
  - un paso de la secuencia se registra como siempre;
  - una respuesta de conversación va como `conversation`: no cuenta como uno de los tres mensajes, pero mueve «Último contacto» y la fila sale de la lista.
  - En los dos casos, con la línea abierta: queda como la línea confirmada de esa persona.
- **Respuestas automáticas:** «Gracias por comunicarte con…», «Bienvenido a…», «Nuestro horario…» y «Esta empresa usa un servicio seguro de Meta…» van aparte, en «Respuestas automáticas», y no se contestan.
  - Tampoco cuentan en «Respondieron»: si alguien figura «Respondió» y lo único que llegó es eso, la etapa dice «Solo respuesta automática».
  - Turnia lo corrige solo en la próxima lectura.
  - La regla es una copia de la de Turnia (`isAutomaticReply`): si cambia una, cambiar la otra.
- **Línea abierta:** se elige la cuenta abierta en WhatsApp Web («Línea abierta en WhatsApp Web»). Las filas de la otra línea van al final, con el aviso de cambiar de cuenta, y llevan `data-line-ok="false"`.
- **Número compartido:** dos personas con el mismo celular (dos profesionales del mismo consultorio) son una sola fila, con «Mismo número que…». La cola de Hoy y la de Enviar tampoco los ofrecen dos veces. Si a uno se le escribió hoy, el otro no vuelve a la cola ese día.
- **Demo equivocada:** antes de mandar se controla que el link `/p/<código>` del mensaje sea el de esa cuenta. Si es de otra, la fila (y la tarjeta de Enviar, y la tarea de Follow-up) avisa de quién es y no deja registrar el envío.
- **Derivación:** cuando la recepción pasa el WhatsApp del doctor, «Derivó a otro número» lo guarda en la misma cuenta. Queda el mismo código y la misma demo, y el número anterior va a las notas (`refer` en Turnia; en habita. suma el contacto a la inmobiliaria). Hay que contestarle primero a la recepción y después cargar el número.
- **Para un agente:** cada fila (`data-testid="reply-item"`) tiene `data-phone`, `data-line`, `data-line-ok`, `data-wa-url`, `data-demo-url`, `data-demo-ok`, `data-template` y `data-state`, además de:
  - `reply-last-message`, `reply-message` (y `reply-message-2` si son dos);
  - `reply-copy`, `reply-open`, `reply-sent`, `reply-refer`, `reply-pick`.
  - En la vista hay un bloque propio, **«Instrucciones para el agente de IA · Responder»**. Explica cómo abrir el chat con la búsqueda nativa por teléfono (WhatsApp Web ignora los clics simulados), cómo verificar que es el chat correcto antes de escribir y cómo registrar el envío.

- **Buscar en el historial de WhatsApp (Turnia, 10/11):** al pie de Respuestas y de la bandeja de WhatsApp anterior. Busca palabras («precio costo cuanto») en lo que escribieron las personas en las dos líneas, en los últimos 100 mensajes de cada chat; la lectura diaria guarda solo el último. Sin tildes ni mayúsculas y sin las respuestas automáticas. Turnia la hace (tiene las claves de WAHA) y solo lee. En habita. no hace falta: su bandeja ya guarda cada respuesta.

**Feedback de la operación del 10/11 (Turnia):**
- **La cola de «Prospectado» ya no trae números con chat.** Turnia saca de «Sin saludar» cualquier número con un chat nuestro en alguna línea o con la línea confirmada, aunque lo comparta con un colega. Y la lectura de WhatsApp registra con su fecha lo que se mandó por fuera del panel (saludo, permiso, link) a quien no tenía nada registrado.
- **La línea de cada uno en la cola:** cada fila muestra 0022 o 5483 si ya hay un chat o la línea está confirmada, y hay un filtro por línea («Línea 0022», «Línea 5483», «Sin chat») para operar las dos en paralelo.
- **¿Tienen WhatsApp?** En la etapa Prospectado de Turnia, «Verificar 20 números»: Turnia le pregunta a WhatsApp si cada número tiene WhatsApp (no le manda nada a nadie) y corrige fijo o celular. Va de a 20 y despacio, para no exponer la línea.
- **Respuestas sugeridas nuevas en Responder:** si contesta el profesional en persona («Soy la Dra. …»), el Paso 2 y el Paso 3 le hablan a él; si la recepción pregunta «¿ya hablaste con la Dra.?», la respuesta transparente con el link; si el «no» ya dice que tienen un sistema, se pregunta cuál; si desconfían del link, no se insiste y se ofrece una llamada. Los textos se editan en Turnia (Panel → Prospección → Mensajes).

**En todo el panel (09/11):**
- **Buscador global**, arriba a la derecha (en celular, la lupa al lado de la cuenta): por nombre, consultorio o inmobiliaria, código (el de la demo, `perez-a1b`) o teléfono (alcanzan los últimos 3 números). Encuentra a cualquiera de habita. o Turnia, esté o no en la cola del día, y abre su ficha. Con `/` o Ctrl/Cmd+K se va directo al buscador. No es lo mismo que «Buscar contacto…» de la cola, que busca solo dentro de lo que la cola tiene filtrado.
- **Las filas de Hoy** llevan `data-phone`, `data-wa-url` (con el mensaje que le toca), `data-demo-url`, `data-state` y `data-line`. Muestran los mensajes usados (x/3), la línea y si comparten el número.
- **«Ya lo mandé»** en cada fila de Hoy y en la ficha («Ya lo mandé a mano»): registra un envío hecho directo desde WhatsApp, sin pasar por la cola.
- **Conversaciones abiertas** se muestra completa (antes cortaba en 15).

## Enviar con un agente de IA (`?vista=enviar`)

Una sola tarjeta en un lugar fijo, para una persona o para un agente con computer use (por ejemplo, Claude en Chrome, que alterna entre este panel y la pestaña de WhatsApp Web). En la vista están las **instrucciones para el agente**, listas para copiar.

- **Orden:** en Turnia, primero van las respuestas al saludo o al pedido de permiso que tienen un paso pendiente. Después van los seguimientos que tocan hoy, los saludos por revisar y los nuevos hasta la meta del día. «Saltar» lo manda al final de la sesión. Las conversaciones abiertas después de recibir la demo se atienden en Follow-up.
- **Línea de WhatsApp (Turnia)**. El filtro permite ver las cuentas con historial verificado para cada número o con la línea todavía sin verificar. Una persona con chat confirmado en ambos aparece en los dos filtros. Antes de enviar, revisá qué cuenta está abierta en WhatsApp.
- **Estado en `data-state`** de `[data-testid="agent"]`: `ready` (se puede abrir), `check` (mirar si respondió el saludo), `opened` (falta confirmar), `wait` (pausa entre envíos), `paused` (fuera de horario o solo lectura), `done` (meta cumplida o cola vacía), `stopped` (tres «no salió» seguidos: revisar WhatsApp).
- **Datos para verificar:** `agent-name`, `agent-phone` (con 549), `agent-message` (el texto exacto), y en la tarjeta `data-account-id`, `data-phone`, `data-expected-name`, `data-template` y `data-wa-url` (el link de WhatsApp Web).
- **Botones:** `agent-open-whatsapp`, `agent-confirm-sent`, `agent-not-sent`, `agent-no-whatsapp`, `agent-skip`, `agent-open-chat`, `agent-replied` y `agent-override-hours`.
- **Ritmo:** después de cada envío confirmado, una pausa al azar de 45 a 90 segundos (`pacing` en `units.js`). Franjas de envío (`sendWindows`): Turnia 8:30–9:30 y 13–14:30; habita. 9–12:30 y 15–18. Fuera de franja, «Mandar igual» (con confirmación) vale hasta el fin del día.
- **WhatsApp:** abre WhatsApp Web directo (`web.whatsapp.com/send`), sin la página intermedia de `wa.me`; en el celular, `wa.me` abre la app. WhatsApp Web no deja que otra página reutilice su pestaña (política de aislamiento), así que cada apertura es una pestaña nueva: el agente la cierra después de enviar.

### Auditoría contra los paneles originales (04/11/2026)

| Tema | Turnia (`/panel/prospeccion`) | habita. (`/admin/prospeccion`) | Este panel, antes | Ahora |
| --- | --- | --- | --- | --- |
| Abrir WhatsApp | WhatsApp Web directo en la computadora | `wa.me` en una pestaña nueva | `wa.me` y una pestaña nueva por envío | WhatsApp Web directo; `wa.me` solo en el celular |
| Cuándo cuenta el contacto | Al tocar (se deshace si no salió) | Al confirmar que salió | Al confirmar | Igual, y la pregunta «¿salió?» sobrevive a una recarga |
| Doble registro | — | Clave de idempotencia | Posible | Un reintento del mismo paso en 2 minutos no suma (planilla y API de Turnia); doble clic bloqueado |
| Confirmaciones | — | En la página | `confirm()` del navegador | En la página, con doble toque (los diálogos del navegador traban a los agentes) |
| Selectores estables | — | `data-testid` | No | `data-testid` en cola, botones, confirmación y ficha |
| Ritmo y horario | Reglas escritas | — | Solo texto | Pausa al azar entre envíos y franjas horarias en el modo Enviar |
| Para un agente | — | Guía de operación | — | Modo Enviar + instrucciones copiables |

**Lo que sigue (no hecho):**
- Un bloqueo por persona mientras alguien la está contactando (habita. lo tiene): hoy, si una persona y un agente operan la misma cola a la vez, podrían abrir el mismo contacto. Mientras tanto: un solo operador por unidad.
- Leer las respuestas solas (WAHA en Turnia) en vez de mirar el chat para «¿respondió el saludo?».
- Detectar en WhatsApp Web el aviso de número inválido sin que el agente lo tenga que leer.

## Bandeja comercial: Follow-up de todas las unidades (08/11)

Chapa Labs es la pantalla comercial única de habita. y Turnia. **No guarda ni recalcula la cola:** cada app la arma con sus etapas, sus reglas, sus bloqueos, sus tomas de 10 minutos y sus resultados (habita.: amoblaia `src/lib/followup`; Turnia: turniasalud `src/lib/sales/followup-queue.ts`). Chapa la lee, la junta (`prospecting/followup.js`, puro) y manda cada acción a la app de su unidad a nombre de quien opera.

- **«Todas»** tiene las pestañas **Hoy** (la cola de las dos unidades: respuestas, demos pendientes, seguimientos y contactos nuevos; programadas y bloqueadas con su motivo), **Pipeline** (el embudo de cada producto con sus etapas, sin sumar etapas distintas), **Prospectos** (todos los que tienen una próxima acción), **Secuencias** (reglas y versiones de cada producto; nueva versión, «Probar 50/50», activar, prender o apagar reglas de habita.), **Rendimiento** (por versión y por responsable) y **Resumen** (el de siempre). Filtros: producto, tipo de acción, prioridad, responsable y texto.
- **En cada unidad**, la pestaña **Follow-up** muestra lo mismo filtrado a esa unidad.
- **Ejecutar**: tocar una tarea la toma (claim) en la app; mientras la tenés, la otra persona ve «Lo tiene Facu» y no puede tomarla ni confirmarla. El detalle tiene tres partes, como el de habita.: contexto (situación, respuesta, prioridad, responsable, historia), mensaje (paso a paso, con copiar) y checklist con Abrir WhatsApp, Confirmar envío (en dos clics), No salió, Reprogramar y Siguiente pendiente. Confirmar es idempotente en las dos apps.
- **La ficha** de cada cuenta suma «Operación comercial · Follow-up» (su próxima acción y quién la tiene) y «Actividad de producto» (demo, visitas, cuenta, actividad, cliente).
- **Turnia** ya no depende de la planilla espejo: las filas salen de su base (`GET /api/prospeccion?vista=filas`); si eso falla, se lee la planilla como antes.
- **API de Chapa**: `GET ?op=followup&unit=todas` y `POST ?op=task { unit, followup: { op, ... } }`. Cada app recibe `{ by, followup }` en su `/api/prospeccion` con la clave de siempre.
- La cola se relee sola cada 5 minutos mientras se mira (con la pestaña a la vista). Al volver a la pestaña, solo si lo que se ve tiene 5 minutos o más. «↻ Actualizar» y cada acción la releen al momento.
- **WhatsApp de Turnia** (en Hoy, con «Todas» o Turnia): la lectura diaria de los chats de sus dos líneas de WAHA (0022 y 5483). Muestra cuándo se leyó, el estado de cada línea, conversaciones, cuántos respondieron, cuántos esperan respuesta (el último mensaje es de ellos) y las respuestas nuevas, con la lista de a quién falta contestarle y «Abrir». La lee Turnia (no manda nada) y cada respuesta nueva pasa sola a «Respuestas para atender». El cron de Vercel (`vercel.json`, todos los días a las 8 de Argentina) llama `GET /api/prospecting?op=whatsapp-cron`, que no pide sesión, solo dispara la lectura y devuelve los totales; el botón «Leer WhatsApp ahora» hace lo mismo con `POST ?op=task { unit: "turnia", followup: { op: "whatsapp-sync" } }`. Turnia no repite una lectura de menos de 10 minutos. Las respuestas automáticas de WhatsApp Business no cuentan; «corregidas» son las personas que una lectura anterior había abierto por una de ellas y volvieron a como estaban.
- **Para Facu en la cola (19/11):** una tarea pasada a Facu o con una respuesta para él (audio, pregunta no cubierta) la app la deja «bloqueada», y una respuesta que llega después de la última acción ya ejecutada (un audio al saludo) no deja ninguna tarea. Antes no se veían en la vista FACU. Ahora `followup.js` (`forFacu`) las suma a la cola como filas **«Para Facu»** (responsable Facu, no se ejecutan desde la cola): las bloqueadas con «Pasada a Facu» o «Asignada a Facu» y, en habita., cada respuesta de la bandeja con estado `facu` que no tiene una tarea lista. No cambia ninguna regla de las apps.
- **«EJECUTAR» en lo que es de Facu (19/11):** esas filas no tenían botón porque el panel solo dejaba ejecutar lo que no estaba bloqueado, y «pasada a Facu» se arma como un bloqueo (es lo que la saca de la cola de la extensión). Ahora habita. manda `heldFor` («Facu» o «Axel») cuando lo único que frena la tarea es ser de una persona: el panel muestra «EJECUTAR →» igual que en la vista EXTENSIÓN (`fuStopped` en `app.js`) y la app deja tomarla por id y confirmarla; la extensión sigue sin tomarla (no entra en «tomar la siguiente» y la app rechaza que el bot la confirme). Si debajo hay otro bloqueo real (cupo, inmueble candidato, Prospectos) o es un primer contacto, sigue sin botón. Una respuesta para Facu sin tarea armada muestra «RESPONDER →», que abre su WhatsApp. En Turnia no aplica: ahí el responsable es solo una asignación y esas tareas ya se ejecutaban.
- **Registrala a mano (habita.):** lista también a los contactados que ya no tienen tarea (los ejecutados de la semana) y guarda la **hora real** de la respuesta (`hora`). Para un audio: texto «Audio de 0:09» y clasificación «Audio», que la manda a Facu.
- **El panel sigue abierto sin contraseña** (decisión del 08/11): antes de compartir el link, poner `PROSPECTING_PASSWORD` en Vercel.

### Leads (`?vista=leads`, 19/11)

Pestaña de Follow-up, después de Embudo: cuántos leads hay en cada etapa, en qué estado de la cola está cada uno, por qué no sale y qué reglas activas dejaron de salir.

- **Para revisar:** las reglas activas con leads que no salen hace más de 3 días, y las tareas listas que nadie mandó en 2 días. Tocando una se abre la etapa con su filtro.
- **Una tarjeta por etapa:** el total, una barra por estado, cuántos están trabados (esperando al equipo, con una respuesta sin clasificar o bloqueados), qué ya logró y qué le falta, y las reglas de la etapa con su último envío (en rojo la que no sale).
- **Detalle:** cada lead con su estado («Esperando a Facu», «Bloqueada»…), el motivo, la situación, el avance, la última regla que le salió y la próxima acción. «Tomarla» si está lista, «Retomar» si se pasó a Facu o Axel, o «Ver ficha».
- La vista la arma habita. (`src/lib/followup/leads.ts` en amoblaia). Turnia, hasta que su API mande `leads`, muestra solo lo pendiente de su cola, sin días ni última regla, y la pantalla lo avisa.

## Liquid glass

Fondo: `prospecting/fondo.jpg`, «St. Moritz on an evening during the winter in Switzerland», de [GoodFreePhotos](https://www.goodfreephotos.com/Free-Stock-Photos/st-moritz-on-an-evening-during-the-winter-in-switzerland.jpg.php) (CC0, dominio público). Para cambiarlo alcanza con reemplazar el archivo; sin archivo queda la luz de color.


Investigación (noviembre de 2026):

- [kube.io · Liquid Glass in the browser](https://kube.io/blog/liquid-glass-css-svg/): la técnica de referencia. Refracción real con un mapa de desplazamiento calculado para un bisel convexo y aplicado con `backdrop-filter: url(#filtro)`.
- [rizroze/liquid-glass](https://github.com/rizroze/liquid-glass): la misma idea en un archivo sin dependencias, con aberración cromática y caída automática a `blur()` fuera de Chromium.
- [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react): la más usada en React (refracción, blur y aberración cromática). Este repo no usa React ni compila, así que se tomó la técnica y no la librería.
- [w3c/svgwg#1142](https://github.com/w3c/svgwg/issues/1142) y WebKit Bug 245510: hoy solo Chromium aplica filtros SVG en `backdrop-filter`; Safari y Firefox los ignoran.

Lo que quedó en `glass.js` y `glass.css`:

- `glass.js` calcula, para cada elemento con `data-liquid`, un mapa de desplazamiento del tamaño del elemento (perfil tipo squircle: el borde «estira» lo que hay detrás) y arma un filtro SVG con blur, desplazamiento por canal (aberración cromática leve) y saturación. Se rehace solo cuando cambia el tamaño. Se usa en la barra superior, el indicador de la unidad, la ficha y la confirmación de envío; las tarjetas usan vidrio esmerilado (la refracción en todas sería pesada).
- En Safari y Firefox, o con «Reducir transparencia», queda el vidrio esmerilado (blur, saturación y el brillo del borde), que se ve bien solo. Con «Reducir movimiento» el fondo no se mueve.
- Los datos van sobre vidrio con suficiente opacidad para leerse; los colores de cada unidad son los del tablero (Turnia verde agua, habita. naranja).

**El tablero (home) usa el mismo sistema** (noviembre de 2026): `dashboard-glass.css` va después de `styles.css` y lo pasa a vidrio (misma foto y velo, barra flotante con refracción, tarjetas, filtros, tablas y tooltip de vidrio, pestañas con una píldora que se desliza). Los gráficos entran animados la primera vez que se abre cada vista: la línea se dibuja, aparece un área con degradé debajo, los puntos y las barras crecen y los números cuentan hasta su valor; los datos en vivo que llegan después redibujan sin repetir la entrada. Prospección tiene la misma entrada (tarjetas en cascada, barras del embudo y de contactos por día, el anillo de la meta y los KPI). Todo respeta «Reducir movimiento».

Repos revisados para esto (estrellas de GitHub al 5/11/2026): [rdev/liquid-glass-react](https://github.com/rdev/liquid-glass-react) (6,6k, React, sin cambios desde 2025), [AndrewPrifer/liquid-dom](https://github.com/AndrewPrifer/liquid-dom) (2,6k, WebGPU; para HTML pide una API experimental de Chrome), [shuding/liquid-glass](https://github.com/shuding/liquid-glass) (1,2k, el shader SVG para copiar), [naughtyduk/liquidGL](https://github.com/naughtyduk/liquidGL) (1k, WebGL/WebGPU sobre una captura de la página; hasta ~30 elementos y sin elementos fijos) y [dashersw/liquid-glass-js](https://github.com/dashersw/liquid-glass-js) (1,7k). No hay un repo de tablero de datos en liquid glass que valga la pena tomar entero: los de WebGL no sirven para una página con muchas tarjetas que se redibujan, y la refracción SVG (la de rdev y shuding) es la que ya usa `glass.js`. Los gráficos siguen siendo SVG propios (sin librería): así se mantienen las reglas del tablero (una sola escala, colores por proyecto, tooltip con cruz).

## Puesta en marcha (una vez)

### 1. Cuenta de servicio de Google

Es un «usuario robot» de Google: un email del tipo `chapa-labs@proyecto.iam.gserviceaccount.com` con una clave. El servidor de chapa-labs la usa para leer y escribir las planillas sin que nadie tenga que iniciar sesión con su Google ni reconectar cada 7 días. Solo ve las planillas que se comparten con ese email, como si fuera una persona más.

1. [Google Cloud Console](https://console.cloud.google.com/) → el proyecto de Turnia (el de Calendar) u otro → APIs y servicios → Biblioteca → **Google Sheets API** → Habilitar.
2. IAM y administración → **Cuentas de servicio** → Crear (por ejemplo `chapa-labs-prospeccion`). Sin roles.
3. En la cuenta → Claves → Agregar clave → JSON. Se descarga un archivo: no subirlo al repo (es público).
4. En Vercel → proyecto `chapa-labs` → Settings → Environment Variables → `GOOGLE_SERVICE_ACCOUNT_JSON` con el contenido entero del archivo (empieza con `{` y termina con `}`). Si se pegó solo la clave privada (`-----BEGIN PRIVATE KEY-----…`), también anda, pero hay que agregar `GOOGLE_SERVICE_ACCOUNT_EMAIL` con el `client_email` del archivo. La pantalla de conexión de `/prospecting` dice qué falta.

### 2. Contraseña del equipo (opcional)

- `PROSPECTING_PASSWORD` (12 caracteres o más). **Hoy no está puesta**: el panel queda abierto y solo pide un nombre (queda en cada contacto que se registra). Ojo: así, cualquiera que tenga el link ve nombres y teléfonos y puede registrar contactos en habita. Cuando se ponga, cada persona entra con su nombre y la contraseña, y la sesión dura 30 días.
- Opcional, `PROSPECTING_SECRET` (32 caracteres o más) para firmar la cookie.

### 3. La planilla de cada unidad

| Unidad | Variable | Planilla | Pestaña | Modo |
| --- | --- | --- | --- | --- |
| habita. | `HABITA_PROSPECTING_SHEET_ID` | «Prospecting Habita» | `Prospectos` | Respaldo: con la clave de su API, las cuentas y las acciones van por habita. |
| Turnia | `TURNIA_PROSPECTING_SHEET_ID` | «Turnia · Prospección y pedidos de demo» | `Prospección` | Lee la planilla; escribe por la API de Turnia |

El id es lo que va entre `/d/` y `/edit` en el link de la planilla. Va en Vercel y no acá porque el repo es público. Cada planilla se comparte con el email de la cuenta de servicio (`...@...iam.gserviceaccount.com`): **Editor** la de habita., **Lector** alcanza para la de Turnia. Después, **Redeploy**.

**habita. (con su API).** La base es la del panel de habita. (`/admin/prospeccion`); la planilla solo lo alimenta (cada hora, `scripts/prospeccion-sync.gs`). Con `HABITA_METRICS_SECRET` (o `HABITA_PROSPECTING_SECRET`), el mismo valor que `METRICS_SECRET` en habita., las cuentas y su historia se leen de `GET https://www.habitaia.app/api/prospeccion` y cada acción va por `POST` a la misma ruta, con las reglas de ese panel (solo números revisados, bajas, tres pasos, evidencia; «Mandé el mensaje» prepara, abre y confirma de una). Los mensajes y las metas siguen en la planilla. Sin la clave, el panel avisa y opera sobre la planilla como antes. **Sincronización de la planilla:** el script por hora de la planilla (`scripts/prospeccion-sync.gs`) no estaba corriendo, así que la base de habita. quedaba atrás de la planilla. Ahora la hace este panel: al abrir habita., si la última importación tiene más de una hora, manda la pestaña «Prospectos» (como se ve) a `POST /api/prospeccion { sync }`, que la importa igual que el script (cuentas nuevas, cambios y los «Enviado» con fecha como envíos históricos; las filas que se parecen a otra inmobiliaria quedan para revisar en el panel de habita.). En Cuentas, «Traer la planilla» lo hace en el momento.

**habita. (sin su API).** El panel reconoce sus columnas (Inmobiliaria, SDR, Número, Confianza del número, Estado, Fecha envío, Grupo Habita…), escribe con su mismo vocabulario («Enviado», «Número incorrecto», «No interesado») y la fecha de envío como día, así que la sincronización por hora con `/admin/prospeccion` (`scripts/prospeccion-sync.gs` en amoblaia) sigue funcionando. «Motivo / próximo paso» (la nota de la investigación) se muestra como señal y no se pisa: el próximo paso del panel va en una columna propia que se agrega al primer cambio. En la vista de la unidad, «Preparar la planilla» agrega las pestañas Actividad y Mensajes.

**Turnia.** Su planilla la escribe la app de Turnia: con cada cambio en su panel reescribe la pestaña «Prospección» entera. Por eso el panel la **lee** (siempre al día) pero **no la escribe**: cada acción de `/prospecting/turnia` va a la API de Turnia (`POST https://turniasalud.app/api/prospeccion`), que aplica las mismas reglas que su panel (saludo primero, tres mensajes, la baja para siempre, PostHog) y vuelve a copiar la planilla.

- La clave: `TURNIA_METRICS_SECRET` en chapa-labs (la misma que `METRICS_SECRET` en Turnia, que ya usa `/api/metricas`). Si se quiere una clave aparte para escribir: `TURNIA_PROSPECTING_SECRET` acá y `PROSPECTING_API_SECRET` en Turnia. Otra URL: `TURNIA_PROSPECTING_API_URL`.
- Sin clave, Turnia queda en solo lectura y la ficha lleva al panel de Turnia.
- «Contactado» sin mensajes y con «Saludo enviado» se lee como «Saludado» (esperan la demo); «Sin WhatsApp» como número inválido. «Interesado» se guarda en Turnia como «Respondió» con el detalle. Abrir o probar la demo lo registra Turnia sola.
- La historia completa de cada persona queda en el panel de Turnia (acá no hay pestaña Actividad).
- **Mensajes:** los de Turnia son los mismos de su panel (Prospección → Mensajes): se leen y se guardan por su API, así que editarlos acá los cambia allá. Los de habita. se guardan en la pestaña «Mensajes» de su planilla.
- **Cuenta:** cuando se le da acceso a una clínica real, se vincula en la ficha (sección Cuenta). Así «cuentas creadas» y «activas» cuentan solo lo que viene de la prospección: las clínicas de otras fuentes (como Guerra–Mininni) no entran.

### Embudo contra la meta

En el Embudo de cada unidad y en el resumen. Base: **250 saludos por semana** (se escala al período; en «Histórico», desde el primer contacto). Cada paso tiene la conversión esperada sobre el anterior. Cada unidad tiene el suyo, según cómo vende:

**Los pasos son las etapas del Follow-up de cada unidad (11/11/2026)**, para que el Resumen, el Embudo y la cola cuenten lo mismo. Cada paso incluye a los siguientes.

**Turnia** (etapas: Saludado, Demo enviada, Demo visitada, Conversó con Sofi, Cuenta creada, Cuenta activa, Cliente).

| Paso | Meta (clave) | De dónde sale |
| --- | --- | --- |
| Contactados | 250 por semana (`saludos`) | Planilla: saludo o primer contacto |
| Demos enviadas | 15% (`demos_enviadas`) | Planilla: al menos un mensaje con la demo |
| Demos visitadas | 65% (`visitadas`) | Planilla: abrieron su demo (`/p/…`) |
| Conversaron con Sofi | 50% (`interaccion`) | Planilla: conversaron con Sofi en su demo |
| Cuentas creadas | 45% (`cuentas`) | Planilla: «Cuenta creada» |
| Cuentas activas | 80% (`activas`) | Planilla: «Cuenta activa» |
| Clientes | 60% (`clientes`) | Planilla: «Cliente» / «Cliente desde» = setup y mes 1 cobrados |

**habita.** (etapas: Contactado, Interesado, Demo enviada, Demo visitada, Demo con interacción, Cuenta creada, Cuenta activa, Cliente). Cada inmobiliaria cuenta en el período en que llegó por primera vez al paso: volver a marcarla «Interesada», reenviarle la demo o que la vuelva a abrir no la cuenta de nuevo.

| Paso | Meta (clave) | De dónde sale |
| --- | --- | --- |
| Contactados | 250 por semana (`saludos`) | Planilla: «Enviado» |
| Interesados | 20% (`interesados`) | App: primer interés o primera demo enviada en el período (`prospeccion.periodo.interesados`) |
| Demos enviadas | 75% (`demos_enviadas`) | App: demos enviadas a las cuentas prospectadas |
| Demos visitadas | 60% (`visitadas`) | App: abrieron su demo (`prospeccion.periodo.visitadas`) |
| Demos con interacción | 50% (`interaccion`) | App: hicieron algo más que abrirla (`prospeccion.periodo.conInteraccion`) |
| Cuentas creadas | 50% (`cuentas`) | App: crearon o reclamaron su cuenta |
| Cuentas activas | 50% (`activas`) | App: primera ambientación propia |
| Clientes | 25% (`pagos`) | App: primer pago aprobado |

Las claves cuyo % cambió de base son nuevas (`demos_enviadas` y, desde el 13/11, `cuentas` en lugar de `cuentas_creadas`, porque ahora se mide sobre «Demos con interacción»): una meta guardada con la definición anterior no se aplica a la nueva.

**Metas ajustables:** en el Embudo, «Editar metas» cambia los saludos por semana y el % de cada paso. Son del equipo (las ve todo el que abre el panel) y se guardan donde vive cada unidad: **Turnia**, en su configuración por su API (los saludos por semana son la misma meta semanal de su panel, `outreach_weekly_goal`; los % en `outreach_funnel_rates`); **habita.**, en la pestaña «Metas» de su planilla (se puede editar ahí también: el % como «45» o «45%»). «Volver a las de fábrica» vuelve a las de `units.js`.

### Onboarding de Turnia (`?vista=onboarding`)

Posventa, fuera del embudo: por cada cliente (marcado «Cliente» o con cuenta vinculada), las dos garantías del Programa Fundadores. **Operativa en 14 días** desde «Cliente desde» (si no, se devuelve el setup) y **50 interacciones en su primer mes** desde «Operativa desde» (si no, el mes 2 es gratis). «Operativa» es la primera conversación de Sofi en su clínica real (la que se vincula en la ficha, sección Cuenta). Marca en riesgo lo que está por vencer o no llega al ritmo. Los datos salen de las columnas «Cliente desde», «Operativa desde» e «Interacciones del primer mes» de la planilla de Turnia. La garantía de Revenue Growth (100 pacientes dormidos en 30 días) todavía no está.

Cada paso de la planilla incluye a los siguientes (quien conversó en la demo también cuenta como visita). Las metas están en `targets` de cada unidad (`prospecting/units.js`). Lo de la planilla es la cohorte contactada en el período; lo de la app, el mismo período desde su `/api/metricas`. Sin dato, el paso dice «Sin datos».

### Qué se escribe en la planilla

- **Prospectos**: solo las celdas que cambian de esa fila (etapa, fechas de contacto y de cada hito, mensajes, próximo paso, notas, baja, actualizado). Las columnas que el panel necesita y faltan se agregan al final. Nada se borra; las columnas propias se conservan y se ven en la ficha.
- **Actividad**: una fila por evento (fecha, ID, cuenta, tipo, canal, plantilla, detalle, quién). Solo se agrega.
- **Mensajes**: las plantillas. Se editan en la planilla y el cambio llega a todo el equipo. Variables: `{saludo}`, `{nombre}`, `{organizacion}` (o `{consultorio}`, `{inmobiliaria}`), `{destinatario}` (Turnia: «la Dra. Pérez»), `{zona}`, `{link}`.
- Si dos personas tocan la misma cuenta a la vez, gana la primera y a la segunda se le muestra la versión nueva (columna «Actualizado»).
- Una fila sin ID recibe uno estable (`fila-<nombre>`) en su primer cambio.

## Sumar una unidad

1. En `prospecting/units.js`, copiar el bloque de una unidad, cambiarle el `id`, el nombre, el color (`s1`…`s8` de la paleta del tablero), el ICP, la propuesta, las plantillas y `nextTemplate`.
2. Si tiene `/api/metricas`, sumarla en `api/metricas.js` y poner su clave en `metricsKey`.
3. Agregar el id a las rutas de `vercel.json` y de `readRoute()` en `app.js`.
4. Su planilla en `<ID>_PROSPECTING_SHEET_ID`.

## Pendiente

- La lista completa y en orden de lo que falta del centro comercial (tanda real, login, crear demos de habita., respuestas automáticas, retirar lo repetido) está en [`CENTRO_COMERCIAL.md`](CENTRO_COMERCIAL.md) → «Pendientes, en orden».
- Señales de demo de habita. por cuenta (hoy su `/api/metricas` da solo totales): un endpoint por cuenta en amoblaia, o que su panel escriba «Abrió la demo» en la planilla.
- Leer respuestas solas desde WAHA (Turnia) para no tener que marcar «Respondió» a mano (hoy se registran en la tarea, «Registrar una respuesta»).
- Crear una demo de habita. desde Chapa: falta una API segura en amoblaia; por ahora, «Su panel» abre el editor.
- Login por persona (hoy el panel queda abierto, por decisión del usuario).
- Pasar de la planilla a una base cuando el volumen lo pida: el motor no cambia, solo `api/prospecting.js`.

## Prospectos: antes de la cola (habita.)

`/prospecting/habita?vista=prospectos`. Es la base de inmobiliarias que todavía no recibieron el saludo: se les cargan los datos, se ordenan por ranking y las mejores pasan a la cola de Follow-up. Lo que pasa después vuelve como aprendizaje.

- **Lista y ranking:** una fila por inmobiliaria con su ranking (0 a 100), sus tres partes (contacto, encaje, demo), el estado, cuánto de los datos clave está cargado y qué le falta para entrar a la cola. Filtros por estado y búsqueda por nombre, zona o número.
- **Ficha:** al tocar una fila. Un campo por cada dato del catálogo; lo que ya decía la planilla se muestra como referencia y no se guarda solo. «Guardar datos» recalcula ranking y estado. Según el estado: «Pasar a la cola», «Pasar por exploración» (cuando lo único que falta es el encaje mínimo), «Sacar de la cola», «Descartar» (con motivo) o «Reabrir».
- **Sumar las mejores:** pasa a la cola las calificadas de mejor ranking; de cada tanda de 5 o más, 15% entra al azar entre las demás que ya tienen WhatsApp y aviso para la demo.
- **Llenado automático:** debajo de «Sumar las mejores». Activo, cada mañana a las 06:00 habita. suma las mejores calificadas hasta que la cola tenga la meta de primeros saludos listos o esperando cupo (por defecto el cupo diario, 48; vacío vuelve al cupo). Se prende, se apaga y se cambia la meta ahí mismo; «Completar ahora» lo corre en el momento. Abajo dice qué pasó la última vez: cuántas entraron, cuántas por exploración y cuántas faltaron por falta de calificadas. Ops `automatico` y `completar` de `POST /api/prospeccion` (detalle en amoblaia, `docs/PROSPECCION.md` §12). Turnia no tiene Prospectos: sus pendientes ya entran solas a su cola.
- **Avisos para «Crear demo»:** en la ficha, «Precarga 2» y «Precarga 3» van junto al aviso para la demo. El bloque «Avisos para Crear demo» muestra si cada uno se puede importar y con cuántas fotos; habita. los lee de prueba al guardarlos, y «Comprobar avisos» los vuelve a leer. Cuando la inmobiliaria pasa a Interesado, habita. los deja en su panel como «Lista para importar», y la tarea «Crear demo» lo dice en su checklist. «Dejar en su panel» lo hace en el momento, solo con la tarea «Crear demo» pendiente. Si faltan precargas, habita. las busca en la web de la inmobiliaria y la ficha marca «la encontró habita. en su web». El botón **«Crear demo»** abre en habita. la propiedad preparada (sus fotos a un clic) o una demo nueva: es el camino a mano cuando la extensión no puede. Se ve sin tomar la tarea y aunque esté bloqueada: en la tarjeta de la cola (celular y panel lateral), en la tarea abierta como botón principal (arriba de «Antes de mandar»/«Acciones» y en la barra del celular) y en la pestaña Leads, en cada fila de «Interesado, sin demo». Ops `comprobar` y `preparar` (detalle en amoblaia, `docs/PROSPECCION.md` §12). Turnia no lo usa: su demo no lleva propiedades.
- **Agregar:** nombre, web, WhatsApp, zona, fuente y lote. Si se parece a una que ya está (nombre, web o WhatsApp), avisa y pide confirmar.
- **Aviso de web propia:** el aviso para la demo tiene que ser de la web de la inmobiliaria. Con uno de Argenprop, Zonaprop o MercadoLibre no entra a la cola (esos portales no dejan leer el aviso para armar la demo) y «Qué falta» lo dice. El filtro «Falta inmueble» suma las que ya están en cola con un aviso de portal.
- **Ya trabajadas:** la pestaña con todo lo que ya salió de la prospección y en qué quedó (Cliente, Demo con interacción, Interesada, Respondió, Contactada sin respuesta, En cola sin contactar, Número inválido, Perdida, Pidió no ser contactada, Descartada), con el motivo, el primer y el último contacto, WhatsApp, web y SDR. Filtros por situación y búsqueda por nombre, zona, web o número. Al buscar en la lista, si la inmobiliaria ya se trabajó, lo avisa con un enlace a esta pestaña: antes de sumar una nueva, buscala. Sale de `history` de `GET /api/prospeccion?vista=prospectos` de habita.
- **Aprendizajes:** cada variable contra el resultado. «Número válido» es sobre las intentadas; el resto, sobre las de número válido. Elegir un primer mensaje deja solo las contactadas con ese mensaje, para no mezclar prospecto y mensaje.

Datos, estados y ranking son de habita. (amoblaia `docs/PROSPECCION.md` §12). Si falta aplicar su migración, la lista se ve pero no deja guardar, y lo dice. Turnia: pendiente (no tiene Prospectos; «Ya trabajadas» y la regla del aviso se llevan cuando se sume).
