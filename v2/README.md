# TaskTracker v2

Rediseño con tema claro en `/v2/`. **Desde el 3-nov-2026 es la página oficial:** la raíz (`index.html`)
redirige aquí y la versión anterior quedó en `clasica/` (enlace "Versión clásica" en la barra lateral y en Más).
Mockup aprobado: https://claude.ai/artifact/MF6JxKFjrLfreUh93XYZCz

- Sin build, ES modules. `js/app.js` = sesión + router por hash (`#inicio #tareas #finanzas #salud #mas`…).
- `js/db.js` = mismo proyecto de Supabase y misma sesión que v1 (misma clave en localStorage).
- `js/fin.js` = cálculos de finanzas **portados de v1** (saldo, patrimonio, ahorro, presupuesto que se
  repite, metas). Si cambia una fórmula en v1, cambiarla aquí también.
- Patrones de v1: optimista + rollback + toast, `escapeHTML`, inputs ≥16px, `min-width:0`, sin desborde a 375px.
- v2 no registra service worker.
- **Antes de cada commit de v2:** `sh v2/bump-version.sh` (pone el mismo `?v=` en todos los imports e index.html;
  sin esto el navegador mezcla archivos viejos y nuevos durante los 10 min de caché de GitHub Pages).

## Fases
1. ✅ Shell + Inicio (tareas y hábitos en solo lectura).
2. ✅ Finanzas sobre las **tablas de v1** (decisión 2026-11-03: no se crean `fin_*`).
   Captura de Apple Pay: `sql/2026-11-03-captura-wallet.sql` crea `capture_tokens`, `wallet_captures`
   y la función `capture_wallet_tx(p_token, p_amount, p_merchant, p_card)` (security definer, valida
   el hash del token). El Atajo de iOS la llama con la anon key. La cuenta se elige buscando el
   nombre/institución de la cuenta dentro del nombre de la tarjeta; si no hay coincidencia, la
   captura queda "por revisar" en Finanzas.
   `sql/2026-11-03-captura-tarjetas.sql` agrega `capture_card_accounts`: al elegir la cuenta de un pago
   por revisar, la app guarda tarjeta → cuenta y la función la usa primero en los siguientes pagos.
   `sql/2026-11-04-captura-duplicados.sql`: el filtro anti-duplicados (2 min) compara monto + comercio
   + tarjeta; antes ignoraba la tarjeta y se perdía un pago igual hecho con otra tarjeta.
   `sql/2026-11-04-captura-bitacora.sql`: tabla `capture_attempts` (lo que mandó el iPhone tal cual + resultado).
   Los montos inválidos ya no lanzan error (eso borraba la bitácora): se anotan y regresan ok=false.
   Se ve en Finanzas › Apple Pay → Finanzas › "Últimas veces que llegó el Atajo".
3. ✅ Ejercicio + metas de actividad + Whoop (`sql/2026-11-03-ejercicio-whoop.sql`).
   - Tablas `ex_exercises`, `ex_routines`, `ex_routine_items` (series/reps/descanso por lugar),
     `ex_item_options` (varias opciones de ejercicio por lugar; position 0 = principal), `ex_workouts`,
     `ex_sets`, `body_metrics`, `activity_goals`. Rutinas base (Push/Pull/Pierna/Full) y catálogo se crean
     desde la app (`seedRoutines` en `js/salud.js`), no en el SQL.
   - Progresión (`suggestion`): completó todas las series al máximo del rango → +2.5 kg; dos fallas seguidas
     con el mismo peso → −10 % (redondeado a 2.5). "Hoy toca" = siguiente rutina en el orden, tras la última terminada.
   - Whoop: Edge Function `supabase/functions/whoop/index.ts` (OAuth + sync a `whoop_daily` y `whoop_workouts`).
     Los tokens viven en `whoop_tokens` sin políticas RLS (solo la función con service role). La app
     sincroniza al abrir Salud si pasaron más de 2 h. Metas semanales combinan entrenos de v2 + entrenos de
     Whoop que no se traslapan (±15 min).
4. ✅ Tareas (`js/tareas.js` + `js/views/tareas.js`): port fiel de v1 — Hoy (grupos de v1), Orden del día
   (Pointer Events + flechas), Mañana, Próximas, Sin completar, Todas, Pasadas y categorías; formulario con
   día exacto / fecha límite, recordatorio, "ciertos días" (custom:) y 'monthly' viejo se conserva.
   `checkRecurring()` corre una vez por sesión al abrir Inicio o Tareas (igual que v1; el índice único evita
   duplicados si v1 y v2 corren a la vez). Inicio permite marcar tareas y días de hábitos.
5. ✅ Comidas (pestaña de Salud; `sql/2026-11-04-comidas.sql`): `meals` (día, tiempo desayuno/comida/cena/snack,
   kcal y macros), `diet_goals` (kcal/proteína/carbs/grasa diarias) y columnas nuevas en `body_metrics`
   (cadera, pecho, brazo, muslo). Recetario fijo en `js/recetas.js` (29 ideas con ingredientes, pasos y macros
   aproximados; "Ideas para hoy" rota por día y prioriza proteína si falta). Calorías quemadas = kJ de Whoop ÷ 4.184.
6. ✅ Resto de la clásica (4-nov-2026): Objetivos y hábitos (`views/objetivos.js`, `habitos.js`), Recordatorios,
   Notas, Calendario, Estadísticas y "Agregar a Google Calendar" en tareas. Finanzas avanzada (`#finanzas/<tab>`:
   movs, accounts, patrimonio, recurrentes, loans, budget, goals, revision + asistente) = `js/finclasica.js`,
   GENERADO con `python3 v2/build-finclasica.py .` desde la sección FINANZAS de `clasica/index.html` (misma lógica,
   adaptador mínimo; estilos en `css/finclasica.css` con alcance `.fc`). No editar finclasica.js a mano.
   La clásica ya no está en el menú; `clasica/` queda como respaldo.
7. ✅ Estimar comidas con IA (4-nov-2026): en Comidas › Agregar escribes o dictas (Web Speech, es-MX) lo que comiste;
   la Edge Function `supabase/functions/nutricion` llama a Claude (`claude-opus-5-5`, effort low, salida JSON con
   esquema, `fallbacks: "default"`) y regresa hasta 3 preguntas con opciones o el estimado por alimento + total.
   Secrets: `ANTHROPIC_API_KEY` y `ALLOWED_EMAILS`. Probada con cliente simulado (Node).
8. ✅ Asistente con IA (4-nov-2026): Edge Function `supabase/functions/asistente` (una sola, acciones `gym`,
   `estado`, `categorias`, `ideas`, `semana`; mismos secrets que `nutricion`). La app manda los datos ya
   resumidos (no lee la DB). Todo corre solo al tocar un botón; respuestas en caché local (`js/ia.js`).
   - Salud › Ejercicio: "Sugerencia de Claude" (`views/coach.js`) con Aplicar (series/reps) y Crear rutina.
   - Finanzas: "Sugerir categorías" en Apple Pay por revisar y "Estado de cuenta (PDF)" (`views/estado.js`).
   - Comidas: "Ideas a mi medida (IA)" — la función filtra pescado/mariscos además del prompt.
   - Inicio: "Tu semana" (resumen semanal, caché por semana).
9. ✅ Cantidad alterna en recurrentes (16-dic-2026, `sql/2026-12-16-cantidad-alterna.sql`): columna `tasks.alt_amounts`
   = `"1,2@AAAA-MM-DD"` (el primer valor toca esa fecha y rota día con día). La tarjeta muestra «· toca N» según la
   fecha de cada copia (`altAmountFor` en `js/tareas.js`). Se copia a la serie (SERIES_FIELDS) y solo se manda al
   guardar si se usa. Primer uso: Neotrex (1 el 16-dic, 2 el 17-dic…).

## Conectar Whoop (una vez)
1. Corre `sql/2026-11-03-ejercicio-whoop.sql`.
2. En https://developer-dashboard.whoop.com crea una app con los scopes `read:recovery`, `read:cycles`,
   `read:sleep`, `read:workout` (y `offline` si aparece) y el Redirect URL
   `https://citlxgjcshjckxybgist.supabase.co/functions/v1/whoop/callback`.
3. Supabase › Edge Functions › crear función **whoop** pegando `supabase/functions/whoop/index.ts`.
   En su configuración, **apagar "Verify JWT"** (Whoop llama /callback sin sesión; la función valida sola).
4. Supabase › Edge Functions › Secrets: `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET`,
   `APP_URL` = `https://tracking-tasks.vercel.app/v2/` (antes GitHub Pages; cambió el 27-nov-2026). (Opcional `CRON_SECRET` para un cron.)
5. En v2 › Salud › Actividad › **Conectar Whoop**.

Las migraciones de `sql/` las corre Alfredo a mano en el SQL Editor de Supabase.

### Finanzas con datos reales (4-nov-2026) · `sql/2026-11-04-finanzas-reales.sql`
- **Saldos reales** (Resumen › Cuentas): escribes el saldo de hoy de cada banco; ajusta `opening_balance_cents`
  y guarda `assumptions.start_date` = hoy, así los ingresos de antes ya no se piden (evita sumarlos dos veces).
- **Rendimientos** (`js/rendimientos.js`): `accounts.annual_rate_pct` + `yield_since`. Un ingreso por cuenta y mes
  (`transactions.auto_key = yield:<cuenta>:<AAAA-MM>`), interés diario hasta ayer. Si el monto ≠ `auto_amount_cents`,
  lo corregiste a mano y no se vuelve a tocar.
- **Tarjeta** (`F.cardStatus`): deuda total vs. pago para no generar intereses = deuda al último corte (o
  `card_settings.statement_due_cents` si es de ese corte) − pagos después del corte. "Pago del mes" registra el pago
  como transferencia.
- **Ingresos por recibir** en Resumen (`F.expectedIncomes`, mismas reglas que "Este mes"), con aviso si ya registraste
  uno de esa categoría en los últimos 5 días.
- **Ingresos** (Resumen): un botón fijo por fuente (`income_sources`) con su periodo (`F.incomePeriod`: semana lun–dom o
  mes). "Editar" abre "Mis ingresos" (alta/baja/edición; crea la categoría de ingreso con el nombre). Recuerda la última
  cuenta destino por fuente (localStorage `v2IncAcc:<id>`).
- **+ Tarjeta**: crea cuenta `credit` + `card_settings`, apunta en `capture_card_accounts` las tarjetas de Apple Pay
  elegidas y puede mover a la nueva cuenta los gastos ya capturados (el saldo inicial compensa para que la deuda de hoy
  sea la capturada). Cada tarjeta muestra "gastado desde el corte".
- **Pegar movimientos** (tarjeta Estado de cuenta): una línea `fecha ; descripción ; monto ; categoría` por gasto;
  `Préstamo: Nombre` crea/usa una cuenta `lent` y registra transferencia. Salta duplicados (cuenta+fecha+monto) y, por
  defecto, compensa `opening_balance_cents` para no mover el saldo de hoy. Los datos personales NO se guardan en el repo.
- **% tuyo** (`sql/2026-11-04-cuentas-compartidas.sql`, `accounts.owned_pct`, default 100): el patrimonio cuenta solo esa
  parte; las cuentas con menos de 100% no entran en ingresos/gastos (`F.totals`). "+ Cuenta" / "Editar" en Resumen:
  nombre, banco, tipo, saldo de hoy (ajusta el saldo inicial), rendimiento % anual, % tuyo y "quitar" (archiva).
  La pestaña clásica Patrimonio todavía no conoce `owned_pct`.
- **Metas con aportación mensual** (`sql/2026-11-04-aportaciones-metas.sql`, tabla `goal_contributions`): cada meta sin
  cuenta es un "sobre" (`money_goals.saved_cents`); "Aparté" registra la aportación del mes y suma; "Sacar" resta.
  `monthly_contribution_cents` = cuánto apartar al mes. La tarjeta Metas muestra "Este mes: $X de $Y".
- **Ahorro calculado (24-nov-2026):** ahorro = ingresos − gastos del periodo (`F.savingsOf`), sin cuentas que no son
  100% tuyas; no se guarda en ninguna tabla. Transferencias entre tus cuentas (pago de tarjeta, Plata → NU/GBM) no
  cuentan; lo comprado con crédito cuenta al comprar. Tarjeta "Ahorrado en [periodo]" en Resumen (negativo = "Déficit"
  en `--alert`) con Ingresos · Gastos · Ahorro (% del ingreso). Finanzas avanzada usa la misma fórmula (`savedInMonth`).
  Ingresos adelantados (`auto_key income:…:AAAA-MM`) cuentan en el mes que cubren (`F.incomeIn`), no el día que llegaron.
  **Devolución** = ingreso con categoría de GASTO (`F.isRefund`): resta del gasto de esa categoría el día que llega, no es
  ingreso; "+ Gasto" tiene el selector Gasto/Devolución. `monthTotals` de Finanzas avanzada llama a `F.totals`.
- **Metas por % del ahorro** (`sql/2026-11-24-metas-reparto.sql`, `money_goals.alloc_pct` + `alloc_from`): una meta sin
  cuenta = `saved_cents` + su % del ahorro de cada mes desde `alloc_from` (`F.allocatedTo`; meses con déficit dan 0, no
  restan; el mes en curso cuenta). Suma de % ≤ 100 (`F.pctTaken`). Al cambiar el %, `F.allocPatch` pasa lo repartido en
  meses cerrados a `saved_cents` y el % nuevo cuenta desde este mes. Ya no hay "Aparté" ni "Llevo ahorrado"; solo
  "Usé" (resta de `saved_cents`). Metas con cuenta siguen = saldo de la cuenta.
- **Inversiones** (Resumen): por fondo valor, % del portafolio, cambio del mes / 3 meses / desde lo aportado y mini
  gráfica (`F.fundStats`); avisos factuales (`F.fundAlerts`: caída ≥3% en el mes, 3+ meses a la baja, debajo de lo
  aportado, ≥50% en un fondo, valores sin actualizar). "Actualizar valores" guarda `position_valuations` del mes y puede
  leer una captura (asistente `fondos_leer`). "Explicar cómo van" (asistente `fondos`) es solo informativo: el prompt
  prohíbe recomendar comprar/vender/cambiar o sugerir productos.
- **Aviso de sobregasto y dona de Gastos (28-nov-2026, Resumen):** debajo del selector de periodo, aviso "En [mes pasado]
  te pasaste en…" con el presupuesto vigente ESE mes (`F.budgetAt`, `F.overBudgetLastMonth`); ✕ lo oculta ese mes
  (localStorage `v2OverOff` = 'AAAA-MM'). Tarjeta "Gastos" (arriba de Presupuesto): dona SVG por categoría con ‹ › por
  periodos (`F.periodRangeAt`), gasto con la regla de `F.totals` (`F.spendByCat`/`F.isSpendTx`, cuadra con "Ahorrado");
  7 colores fijos a las 7 categorías de más gasto histórico + gris "Otros"; centro = total y ↑/↓ vs. promedio de los
  últimos 3 periodos con gastos desde `AVG_FROM` = oct-2026, cuando empezó a trabajar (en curso: a la misma altura de días). Tocar segmento/fila filtra: total, su promedio,
  presupuesto y movimientos; "Otros" se desglosa. Selección y periodo en `state` (no se guardan).
- **Estado de cuenta (PDF) viejo (28-nov-2026):** casilla "Ya estaba incluido en el saldo" (como en Pegar movimientos):
  ajusta `opening_balance_cents` (+gastos −ingresos registrados) para que el saldo de hoy no cambie. Viene marcada si
  todo el PDF es de antes de `assumptions.start_date`. Sirve para cargar meses pasados solo al historial (dona, promedios).

### Gym, voz y privacidad (5-nov-2026)
- **Entreno:** Enter pasa de kg → reps; Enter en reps marca la serie y salta a la siguiente (inputs `type=number` para que el
  teclado del iPhone traiga Enter). "La vez pasada · fecha: 60×10 · 60×9…" arriba de las series (`suggestion().prevAt`).
- **Tipo de entreno** en Salud: Pierna/glúteo · Push · Pull · Full · Solo cardio (`S.routineOfTag`: la rutina de ese tipo que hace
  más tiempo no haces). "Solo cardio" sin rutina de cardio registra un entreno terminado `Cardio · <tipo>` con sus minutos.
- **Calorías** por entreno (`S.workoutKcal`): Whoop si un entreno de Whoop se empalma; si no, MET 5 × peso × horas.
- **Ilustraciones** (`js/ilustraciones.js`): dibujos de línea por tipo de movimiento, elegidos por nombre o músculo.
- **Dictado** (`bindDictation` en util.js): en iPhone con la app instalada usa el 🎤 del teclado (el del navegador no sirve
  ahí); en Safari/Chrome usa el del navegador y al terminar estima solo. "+ Gasto" entiende "gasté 150 en Oxxo con la BBVA"
  (`parseSpokenExpense`, sin IA: monto, comercio, cuenta y categoría por comercio anterior o palabras).
- **Modo privado:** ojo junto a "+ Gasto"; `F.fmtMoney*` y el `fmtMoney` clásico regresan "$ •••••" (localStorage `v2Privacy`).

### Notificaciones push (5-nov-2026) · `sql/2026-11-05-notificaciones.sql`
- Tablas `push_subscriptions` (un dispositivo por endpoint), `push_prefs` (qué avisos y hora del resumen), `push_log`
  (lo enviado, `unique(user_id,key)` para no repetir). pg_cron llama cada 5 min a la Edge Function `notificaciones`
  con `x-cron-secret` (el SQL del repo trae un marcador; el valor real NO se guarda en el repo).
- Edge Function `notificaciones` (Verify JWT apagado): `mode:"cron"` revisa recordatorios a su hora, tareas con hora
  (10 min antes), pago de tarjeta 3 y 1 día antes (9:00, mismo cálculo que `cardStatus`) y resumen de la mañana;
  `mode:"test"` con sesión manda una prueba. Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.
- App: `service-worker.js` de la raíz (ahora lo registra v2, scope = carpeta raíz de la app; en Vercel `/`) muestra el push y abre la sección.
  Pantalla Más › Notificaciones (`js/views/notificaciones.js`, llave pública VAPID). En iPhone solo desde la app instalada.

### Fotos en Notas y Recordatorios (5-nov-2026) · `sql/2026-11-05-fotos.sql`
- Bucket privado `adjuntos` en Supabase Storage; políticas: cada quien solo su carpeta `adjuntos/<user id>/`.
- `notes.images` y `reminders.images` (text[] de rutas). `js/fotos.js`: achica a 1600 px JPEG, sube con supabase-js,
  muestra con URLs firmadas (1 h) y abre en grande al tocar. Notas pueden ser solo foto. Buscador siempre visible
  (sin acentos ni mayúsculas).


### Plan 2027 (11-dic-2026) · `sql/2026-12-11-plan-2027.sql`
- Ruta `#plan` (barra lateral y Más), vista `js/views/plan.js`, estilos `.pl-*` al final de `css/theme.css`.
- Tablero del plan anual: 3 accionables por día, hábitos (los de Flowday: `habits` + `habit_weeks`, solo la semana actual
  se puede marcar), semana (resultado, accionables, revisión y "Copiar resumen"), entregables por mes (dic-2026 a dic-2027,
  vienen del plan en `DEF` hasta que los editas), métricas con ritmo (raya = avance parejo del año) y ruta de 6 cursos.
- Tabla `plan_data` (kind dia|semana|mes|metrica|config + key + data jsonb, unique por usuario). Upsert con
  `on_conflict=user_id,kind,key`. Sin la tabla, la vista avisa y no guarda.
- Prueba sin Supabase: `.claude/harness/plan.html` (sesión y PostgREST simulados) con el servidor `tasktracker`.
