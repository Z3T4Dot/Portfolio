# Guía: ejecutar los casos de uso pendientes del Wazuh SOC Lab

**Para:** César. **Fecha:** 2026-10-21. **Relación:** [08 · Security Lab](../blueprint/08-security-lab.md)
§5.3, §5.5, §8 y §10.

Esta guía deja listos los tres pasos que el sitio muestra hoy en "Lo que viene". Cuando los ejecutes y
me pases la evidencia (lista al final), cada caso pasa de PLANEADO a REAL en la página del lab. Nada de
esto se publica antes de que exista la captura.

| Caso | Qué demuestra | Tiempo estimado |
|---|---|---|
| UC-01 (recaptura) | La alerta FIM con su `rule.id`, la evidencia central que hoy falta | 20 min |
| UC-02 | Detección de logons fallidos en Windows con las reglas por defecto | 30 min |
| UC-03 | Investigar una alerta real que no generaste, con tu propio método | 45 min |

Las cifras de tiempo son estimaciones, no mediciones. Los `rule.id` que nombro abajo son los que espero
del ruleset por defecto de Wazuh 4.14; **publica los que observes en el dashboard, no estos**.

---

## 0. Antes de empezar

### 0.1 Levantar el stack (hoy no está corriendo)

Docker Desktop está instalado pero apagado, y el agente de Wazuh ya no está en el equipo.

1. Abre Docker Desktop y espera a que diga *Engine running*.
2. En la carpeta de tu clon de `wazuh-docker` (si ya no la tienes:
   `git clone https://github.com/wazuh/wazuh-docker.git -b v4.14.7`), entra a `single-node/`.
3. Si es un clon nuevo, genera los certificados del indexer y levanta el stack, como dice el README
   oficial de esa versión:

   ```powershell
   docker compose -f generate-indexer-certs.yml run --rm generator
   docker compose up -d
   ```

4. Abre `https://localhost` y entra al dashboard.
5. **Cambia la contraseña por defecto** antes de seguir (el README oficial explica cómo). Hoy el sitio
   no afirma nada sobre el endurecimiento del despliegue; si lo haces y lo documentas, se puede contar.

### 0.2 Reinstalar el agente con un nombre neutro

Usa el asistente **Deploy new agent** del dashboard (con tu cambio `enrollment.dns: "localhost"` ya
apunta a `localhost`) y ponle al agente un nombre neutro, por ejemplo `lab-endpoint`. Así el nombre de
tu equipo no aparece en ninguna captura y no hay que redactarlo después.

El asistente genera el comando exacto. Tiene esta forma (ejecútalo en PowerShell como administrador):

```powershell
Invoke-WebRequest -Uri https://packages.wazuh.com/4.x/windows/wazuh-agent-4.14.7-1.msi -OutFile $env:TEMP\wazuh-agent.msi
msiexec.exe /i $env:TEMP\wazuh-agent.msi /q WAZUH_MANAGER='localhost' WAZUH_AGENT_NAME='lab-endpoint'
NET START WazuhSvc
```

Comprueba en el dashboard (Endpoints) que el agente aparece activo.

### 0.3 Preparar las capturas

- Usa un perfil de navegador sin extensiones y recorta solo el área del dashboard.
- No abras la vista de detalle del endpoint: muestra inventario, vulnerabilidades y puntaje CIS de tu
  equipo real (es la captura que decidimos no usar).
- Guarda la hora de inicio y fin de cada prueba. Sirve para correlacionar y para el pie de figura.

---

## UC-01 · Recapturar la alerta FIM

**Objetivo:** tener la alerta de syscheck con `rule.id`, `rule.level`, `syscheck.event`, ruta y hashes.
Hoy el lab dice "Not captured in this lab run" y la página lo respeta.

1. Crea el directorio **antes** de vigilarlo:

   ```powershell
   New-Item -ItemType Directory -Path C:\SentinelTest -Force
   ```

2. En `C:\Program Files (x86)\ossec-agent\ossec.conf`, dentro de `<syscheck>`, agrega tu directiva
   (la misma del lab):

   ```xml
   <directories realtime="yes">C:\SentinelTest</directories>
   ```

3. Reinicia el agente y **espera a que termine el escaneo inicial**. Mientras no termine, los archivos
   nuevos no generan la alerta de "archivo agregado". Esta es la explicación más probable de por qué en
   agosto no se observó el evento de creación; si lo confirmas aquí, el sitio puede decirlo.

   ```powershell
   Restart-Service WazuhSvc
   Get-Content 'C:\Program Files (x86)\ossec-agent\ossec.log' -Wait | Select-String 'File integrity monitoring scan ended'
   ```

   Cuando aparezca la línea, corta con `Ctrl+C`.

4. Ejecuta la prueba, ahora con el borrado documentado:

   ```powershell
   Set-Content "C:\SentinelTest\test.txt" "SENTINEL TEST 001"   # creación
   Start-Sleep -Seconds 10
   Set-Content "C:\SentinelTest\test.txt" "SENTINEL TEST 002"   # modificación
   Start-Sleep -Seconds 10
   Remove-Item "C:\SentinelTest\test.txt"                       # borrado
   ```

5. En el dashboard, módulo **File Integrity Monitoring** → *Events*. Espero tres alertas: archivo
   agregado (554), checksum cambiado (550) y archivo borrado (553). Expande cada documento.
6. Captura: la lista de eventos FIM y el detalle de la alerta de modificación con `rule.id`,
   `rule.level`, `syscheck.event`, `syscheck.path` y los hashes. Exporta también el JSON de esa alerta
   (en el detalle del documento, la vista JSON) y guárdalo.

---

## UC-02 · Logons fallidos en Windows

**Objetivo:** que el lab detecte intentos de inicio de sesión fallidos (evento 4625 del canal Security)
con las reglas por defecto, y que la investigues con tu método. Le da a la misión 02 de Cyber Ops una
contraparte real (08 §8).

**Seguridad de la prueba:** se hace contra una cuenta local de prueba, nunca contra tu cuenta. Windows
11 bloquea una cuenta tras 10 intentos fallidos por defecto; con 8 intentos sobre la cuenta de prueba no
afectas nada más.

1. Comprueba que la auditoría de fallos de inicio de sesión está activa. Uso el GUID de la subcategoría
   "Inicio de sesión" porque el nombre cambia con el idioma de Windows:

   ```powershell
   auditpol /get /subcategory:"{0CCE9215-69AE-11D9-BED3-505054503030}"
   ```

   Si no dice *Error* (o *Failure*), actívala:

   ```powershell
   auditpol /set /subcategory:"{0CCE9215-69AE-11D9-BED3-505054503030}" /failure:enable
   ```

2. Crea la cuenta de prueba (te pedirá una contraseña; usa una cualquiera que no sea tuya):

   ```powershell
   New-LocalUser -Name labtest -Password (Read-Host -AsSecureString 'Contraseña de labtest') -Description 'Cuenta de prueba del Wazuh SOC Lab'
   ```

3. Anota la hora y genera 8 intentos con contraseña incorrecta:

   ```powershell
   $mala = ConvertTo-SecureString 'esta-no-es-la-clave' -AsPlainText -Force
   $cred = New-Object System.Management.Automation.PSCredential('labtest', $mala)
   1..8 | ForEach-Object {
     try { Start-Process cmd.exe -ArgumentList '/c exit' -Credential $cred -WindowStyle Hidden -ErrorAction Stop } catch { }
     Start-Sleep -Seconds 3
   }
   ```

4. Verifica en el propio equipo que Windows registró los fallos:

   ```powershell
   Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4625; StartTime = (Get-Date).AddMinutes(-10) } |
     Select-Object TimeCreated, Id -First 10
   ```

5. En el dashboard, **Threat Hunting** → *Events*, filtra `data.win.system.eventID: 4625`. Espero una
   alerta por intento ("Logon Failure - Unknown user or bad password", 60122) y, si los intentos caen
   dentro de la ventana de la regla, una de varios fallos seguidos (60204). Anota lo que veas de verdad.
6. Expande una alerta y revisa: `rule.id`, `rule.level`, `rule.description`,
   `data.win.eventdata.targetUserName` (debe ser `labtest`), `data.win.eventdata.logonType`,
   `data.win.eventdata.status` y `subStatus`.
7. Investiga con tu método (08 §5.5): ¿la actividad era esperada? Sí: tú la generaste en la ventana
   anotada. Clasifícala (bajo, benigno, ejercicio de validación) y documenta la decisión.
8. Captura: la lista filtrada y el detalle de una alerta (y la de varios fallos, si disparó).
9. Limpia:

   ```powershell
   Remove-LocalUser -Name labtest
   ```

---

## UC-03 · Investigar una alerta real que no generaste

**Objetivo:** aplicar tu método a un evento cuya respuesta no conoces de antemano. Es lo que convierte
el capítulo de Investigación en el más fuerte del lab (08 §5.5).

1. Deja el agente corriendo con tu uso normal del equipo al menos unas horas.
2. En **Threat Hunting** → *Events*, busca una alerta que no hayas provocado. Un buen candidato es
   `rule.id: 60104` ("Windows audit failure event"), que ya apareció en agosto y nunca se investigó.
3. Expande el documento y anota `timestamp`, `rule.id`, `rule.level`, `rule.description`,
   `data.win.system.eventID`, `data.win.system.providerName` y el mensaje.
4. Busca el mismo evento en el equipo para ver el contexto completo (cambia el ID y la hora):

   ```powershell
   Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = <eventID>; StartTime = '<hora de inicio>' } |
     Format-List TimeCreated, Id, ProviderName, Message
   ```

5. Responde la tabla de preguntas de tu método: qué pasó, en qué endpoint, cuándo, qué lo detectó, qué
   evidencia adicional hay y si requiere escalar. Asigna la severidad con tu modelo de cuatro niveles
   (el `rule.level` es la entrada, no la severidad final) y decide: documentar y cerrar, o seguir.
6. Escríbelo con la plantilla de registro de `response/incident-response.md` en un archivo nuevo del
   repo del lab (por ejemplo, `investigations/2026-10-xx-60104.md`).
7. Captura: el detalle de la alerta en el dashboard. Si el mensaje del evento incluye datos de tu equipo
   (nombre, usuario, rutas personales), márcalos para redactar.

---

## Lo que me pasas al terminar

Para cada caso:

- Las capturas en PNG, sin editar (la redacción la hago yo con las mismas reglas de 08 §6).
- Los `rule.id` y `rule.level` que observaste, y la ventana de tiempo de la prueba.
- El JSON de la alerta de UC-01.
- Para UC-02 y UC-03, tu conclusión con tus palabras: clasificación, severidad y decisión.
- Si te animas, una o dos lecciones nuevas con tus palabras (el capítulo de Lecciones las espera).

Con eso, en la página del lab:

- UC-01 suma la captura de la alerta FIM, y el capítulo de Detección deja de depender de "no capturado".
- UC-02 y UC-03 salen de "Lo que viene" y pasan a casos ejecutados, con su evidencia.
- La misión 02 de Cyber Ops puede decir "inspirada en una prueba real del lab" (08 §8). La frase "no
  está conectada a Wazuh" se mantiene.

## Fuera de esta guía (recomendado, en el repo público del lab)

- Quita `screenshots/Captura de pantalla 2026-08-13 123038.png`: expone el número de serie, el
  inventario, los paquetes vulnerables y el puntaje CIS de tu equipo. Borrarla en un commit nuevo la
  saca de la vista, pero sigue en el historial de git; para eliminarla del todo hay que reescribir el
  historial o recrear el repositorio. Como ya fue pública, trata esos datos como vistos y actualiza los
  paquetes que aparecían como vulnerables.
- Agrega la línea de atribución a `wazuh/wazuh-docker` (08 §2), quita el badge "Linux" y corrige la
  mención a Sysmon.
- Con eso hecho, el sitio puede enlazar el repositorio.
