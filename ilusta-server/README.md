# ILUSTA AI Hub — Instrucciones de instalación

## Paso 1 — Crear cuenta en Railway
1. Ve a https://railway.app
2. Haz clic en "Start a New Project"
3. Regístrate con tu cuenta de Google o GitHub

## Paso 2 — Subir el proyecto
1. En Railway haz clic en "New Project"
2. Selecciona "Deploy from GitHub repo" o "Empty Project"
3. Si usas Empty Project → haz clic en "Add a Service" → "Empty Service"
4. Ve a Settings → Source → sube la carpeta completa

## Paso 3 — Configurar las variables de entorno
En Railway ve a tu servicio → pestaña "Variables" y agrega estas:

| Variable | Valor |
|----------|-------|
| ANTHROPIC_API_KEY | tu clave de Anthropic |
| WA_VERIFY_TOKEN | ilusta_webhook_2025 |
| WA_ACCESS_TOKEN | tu token de WhatsApp |
| WA_PHONE_NUMBER_ID | ID de tu número WA |
| WA_BUSINESS_ACCOUNT_ID | ID de tu cuenta Meta |
| FRANCISCO_PHONE | 56984378894 |
| BREVO_API_KEY | tu clave de Brevo |
| WP_URL | https://tu-tienda.cl |
| WP_CONSUMER_KEY | tu consumer key WP |
| WP_CONSUMER_SECRET | tu consumer secret WP |
| ASSISTANT_NAME | Francisco |
| COMPANY_NAME | ILUSTA |
| WAIT_MESSAGE | Dame un momento ⏳ |
| TIMEOUT_MESSAGE | Alguien te contactará pronto |
| ESCALATION_TIMEOUT_MINUTES | 20 |
| MAX_ATTEMPTS | 3 |
| FOLLOWUP_DAYS | 7 |
| PORT | 3000 |

## Paso 4 — Obtener la URL de Railway
Una vez desplegado Railway te da una URL tipo:
`https://ilusta-ai-hub.up.railway.app`

Esa es la URL de tu servidor.

## Paso 5 — Configurar el Webhook en Meta
1. Ve a developers.facebook.com
2. Entra a tu app → WhatsApp → Configuration
3. En Webhook URL pon: `https://tu-url.railway.app/webhook`
4. En Verify Token pon: `ilusta_webhook_2025`
5. Haz clic en Verify and Save

## Paso 6 — Abrir el panel
Abre el archivo `ilusta_hub.html` en tu navegador.
Contraseña: ILUSTA2025 (puedes cambiarla en Config → Seguridad)

¡Listo! El sistema está funcionando.
