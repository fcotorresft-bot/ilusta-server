// ══════════════════════════════════════════════
// ILUSTA AI Hub — Servidor principal
// WhatsApp Business API + Claude IA + Aprendizaje
// ══════════════════════════════════════════════

require('dotenv').config();
const express    = require('express');
const bodyParser = require('body-parser');
const cors       = require('cors');
const path       = require('path');
const fs         = require('fs');

const wa       = require('./whatsapp');
const channels = require('./channels');
const ai      = require('./claude');
const memory  = require('./memory');
const kb      = require('./knowledge');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// ══════════════════════════════════════════════
// UTILIDADES
// ══════════════════════════════════════════════

function log(msg) {
  const line = `[${new Date().toLocaleTimeString('es-CL')}] ${msg}`;
  console.log(line);
}

function getOffers() {
  const offersFile = path.join(__dirname, 'data', 'offers.json');
  if (!fs.existsSync(offersFile)) return [];
  try { return JSON.parse(fs.readFileSync(offersFile, 'utf8')); }
  catch (e) { return []; }
}

// ══════════════════════════════════════════════
// LÓGICA PRINCIPAL DE MENSAJES
// ══════════════════════════════════════════════

async function handleClientMessage(from, name, text) {
  log(`📩 Mensaje de ${name} (${from}): "${text}"`);

  const session  = memory.getHistory(from);
  const history  = memory.getClaudeHistory(from);

  // ── Guarda mensaje del cliente ──
  memory.addMessage(from, 'user', text);
  memory.updateSession(from, { name });

  // ── Obtener historial de WordPress ──
  let purchaseHistory = '';
  try {
    const wp = await getWooCommerceHistory(from);
    if (wp) purchaseHistory = wp;
  } catch (e) { /* no crítico */ }

  // ── Detectar intención ──
  const saidNo   = ai.clientSaidNo(text);
  const wantsBuy = ai.clientWantsToBuy(text);

  // ── Si el cliente quiere comprar ──
  if (wantsBuy && session.status === 'active') {
    log(`💰 ${name} quiere comprar`);
    const response = await ai.generateResponse(
      text, history, 'atencion',
      { clientName: name, purchaseHistory, channel: 'whatsapp' }
    );
    memory.addMessage(from, 'assistant', response);
    await channels.sendByChannel(session.channel || 'whatsapp', from, response);
    return;
  }

  // ── Si el cliente dijo NO ──
  if (saidNo) {
    const offers = getOffers().filter(o => o.activa);
    const offerLevel = session.offerLevel || 0;

    if (offerLevel < offers.length) {
      // Presenta la siguiente oferta
      const offer = offers[offerLevel];
      log(`🎁 Presentando oferta ${offerLevel + 1} a ${name}`);
      const offerMsg = await ai.generateOfferResponse(offer, name, history);
      if (offerMsg) {
        memory.addMessage(from, 'assistant', offerMsg);
        memory.updateSession(from, { offerLevel: offerLevel + 1 });
        await channels.sendByChannel(session.channel || 'whatsapp', from, offerMsg);
        return;
      }
    }

    // Sin más ofertas → cierre + seguimiento
    log(`👋 ${name} rechazó todas las ofertas — cerrando`);
    const closeMsg = await ai.generateClosingMessage(name);
    memory.addMessage(from, 'assistant', closeMsg);
    await channels.sendByChannel(session.channel || 'whatsapp', from, closeMsg);

    const days = parseInt(process.env.FOLLOWUP_DAYS || 7);
    memory.scheduleFollowup(from, days);
    memory.incrementAttempts(from);
    log(`📅 Seguimiento agendado para ${name} en ${days} días`);
    return;
  }

  // ── Respuesta normal con IA ──
  const promptType = session.status === 'new' ? 'ventas' : 'atencion';
  const response = await ai.generateResponse(
    text, history, promptType,
    { clientName: name, purchaseHistory, channel: 'whatsapp' }
  );

  // ── Detectar escalación ──
  if (ai.needsEscalation(response)) {
    log(`🚨 IA no sabe responder — escalando a Francisco`);

    // Avisa al cliente
    const waitMsg = process.env.WAIT_MESSAGE || 'Dame un momento ⏳';
    await channels.sendByChannel(session.channel || 'whatsapp', from, waitMsg);

    // Avisa a Francisco
    const alertMsg = `🔔 *ILUSTA — Pregunta sin respuesta*\n\nCliente: ${name}\nNúmero: ${from}\nPregunta: "${text}"\n\nResponde este mensaje con la respuesta para el cliente.`;
    await wa.sendMessage(process.env.FRANCISCO_PHONE, alertMsg);

    // Guarda pregunta pendiente
    memory.addPending(from, text, name);

    // Timer de 20 minutos
    const timeout = parseInt(process.env.ESCALATION_TIMEOUT_MINUTES || 20) * 60 * 1000;
    setTimeout(async () => {
      const pending = memory.getPendingByPhone(from);
      if (pending && pending.status === 'waiting') {
        log(`⏰ Timeout — ${name} no recibió respuesta en ${process.env.ESCALATION_TIMEOUT_MINUTES} min`);
        const timeoutMsg = process.env.TIMEOUT_MESSAGE || 'Alguien te contactará pronto';
        await wa.sendMessage(from, timeoutMsg);
        memory.resolvePending(from);
      }
    }, timeout);

    return;
  }

  // ── Respuesta normal ──
  memory.addMessage(from, 'assistant', response);
  await channels.sendByChannel(session.channel || 'whatsapp', from, response);
  log(`✅ Respuesta enviada a ${name}`);
}

// ══════════════════════════════════════════════
// LÓGICA DE RESPUESTA DE FRANCISCO
// ══════════════════════════════════════════════

async function handleFranciscoReply(text) {
  log(`👨 Francisco respondió: "${text}"`);

  // Busca si hay una pregunta pendiente reciente
  const allPending = memory.getAllPending();
  const pendingList = Object.values(allPending).filter(p => p.status === 'waiting');

  if (pendingList.length === 0) {
    log('No hay preguntas pendientes');
    return;
  }

  // Toma la más reciente
  const pending = pendingList.sort((a, b) =>
    new Date(b.timestamp) - new Date(a.timestamp)
  )[0];

  const clientPhone = pending.phone;
  const clientName  = pending.clientName;
  const question    = pending.question;

  log(`🔗 Respuesta de Francisco para ${clientName} (${clientPhone})`);

  // ── 1. Redacta la respuesta con tono de IA ──
  const reworded = await ai.rewordFranciscoAnswer(question, text, clientName);

  // ── 2. Envía al cliente por su canal original ──
  const clientSession = memory.getHistory(clientPhone);
  await channels.sendByChannel(clientSession.channel || 'whatsapp', clientPhone, reworded);
  log(`✅ Respuesta enviada a ${clientName} por ${channels.channelLabel(clientSession.channel || 'whatsapp')}`);

  // ── 3. Aprende automáticamente ──
  const learned = kb.addKnowledgeEntry(question, text, 'Francisco');
  if (learned) {
    log(`🧠 Nueva lección aprendida: "${question}"`);
    // Confirma a Francisco que aprendió
    await wa.sendMessage(
      process.env.FRANCISCO_PHONE,
      `✅ *Aprendido y respondido*\nCliente: ${clientName}\nPregunta: "${question}"\nRespuesta guardada en el sistema.`
    );
  }

  // ── 4. Resuelve la pregunta pendiente ──
  memory.resolvePending(clientPhone);
  memory.addMessage(clientPhone, 'assistant', reworded);
}

// ══════════════════════════════════════════════
// WEBHOOK DE WHATSAPP
// ══════════════════════════════════════════════

// Verificación del webhook (Meta lo requiere al configurar)
app.get('/webhook', (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WA_VERIFY_TOKEN) {
    log('✅ Webhook verificado por Meta');
    res.status(200).send(challenge);
  } else {
    log('❌ Token de verificación incorrecto');
    res.sendStatus(403);
  }
});

// Recepción de mensajes — WhatsApp, Instagram y Facebook
app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // Responde rápido a Meta

  try {
    // ── Detecta el canal automáticamente ──
    const channel = channels.detectChannel(req.body);
    if (!channel) return;

    let parsed = null;

    if (channel === 'whatsapp') {
      parsed = wa.parseWebhook(req.body);
      if (parsed?.messageId) await wa.markAsRead(parsed.messageId);
    } else if (channel === 'instagram') {
      parsed = channels.parseInstagramWebhook(req.body);
    } else if (channel === 'facebook') {
      parsed = channels.parseFacebookWebhook(req.body);
    }

    if (!parsed || !parsed.text) return;

    const { from, name, text } = parsed;

    log(`📩 [${channels.channelLabel(channel)}] ${name} (${from}): "${text}"`);

    // ── ¿Es Francisco respondiendo? ──
    if (channel === 'whatsapp' && wa.isFrancisco(from)) {
      await handleFranciscoReply(text);
      return;
    }

    // ── Guarda el canal en la sesión del cliente ──
    memory.updateSession(from, { channel });

    // ── Es un cliente ──
    await handleClientMessage(from, name, text);

  } catch (error) {
    log(`❌ Error procesando webhook: ${error.message}`);
    console.error(error);
  }
});

// ══════════════════════════════════════════════
// API REST PARA EL PANEL
// ══════════════════════════════════════════════

// Estado del sistema
app.get('/api/status', (req, res) => {
  const kbData = kb.getKnowledge();
  const pending = memory.getAllPending();
  res.json({
    status: 'online',
    assistant: process.env.ASSISTANT_NAME || 'Francisco',
    company: process.env.COMPANY_NAME || 'ILUSTA',
    knowledgeEntries: kbData.entries.length,
    lastLearned: kbData.lastUpdated,
    pendingQuestions: Object.keys(pending).length,
    timestamp: new Date().toISOString()
  });
});

// Obtener prompts
app.get('/api/prompts', (req, res) => {
  res.json(kb.getPrompts());
});

// Actualizar prompts desde el panel
app.post('/api/prompts', (req, res) => {
  const { type, blocks } = req.body;
  if (!type || !blocks) return res.status(400).json({ error: 'Faltan datos' });
  kb.updatePrompts(type, blocks);
  log(`📝 Prompt '${type}' actualizado desde el panel`);
  res.json({ ok: true, message: `Prompt '${type}' guardado` });
});

// Obtener base de conocimiento
app.get('/api/knowledge', (req, res) => {
  res.json(kb.getKnowledge());
});

// Obtener preguntas pendientes
app.get('/api/pending', (req, res) => {
  res.json(memory.getAllPending());
});

// Guardar ofertas desde el panel
app.post('/api/offers', (req, res) => {
  const offers = req.body;
  const offersFile = path.join(__dirname, 'data', 'offers.json');
  fs.writeFileSync(offersFile, JSON.stringify(offers, null, 2));
  log('🎁 Ofertas actualizadas desde el panel');
  res.json({ ok: true });
});

// Obtener ofertas
app.get('/api/offers', (req, res) => {
  res.json(getOffers());
});

// Obtener sesiones / contactos
app.get('/api/sessions', (req, res) => {
  const sessionsFile = path.join(__dirname, 'data', 'sessions.json');
  try {
    res.json(JSON.parse(fs.readFileSync(sessionsFile, 'utf8')));
  } catch (e) {
    res.json({});
  }
});

// Enviar mensaje manual desde el panel
app.post('/api/send', async (req, res) => {
  const { to, message } = req.body;
  if (!to || !message) return res.status(400).json({ error: 'Faltan datos' });
  try {
    await wa.sendMessage(to, message);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Iniciar campaña masiva (un contacto de prueba)
app.post('/api/campaign/start', async (req, res) => {
  const { contacts, template } = req.body;
  if (!contacts?.length) return res.status(400).json({ error: 'Sin contactos' });

  log(`🚀 Campaña iniciada — ${contacts.length} contactos`);
  res.json({ ok: true, total: contacts.length });

  // Envío por lotes en background
  const delay = ms => new Promise(r => setTimeout(r, ms));
  for (const contact of contacts) {
    try {
      await wa.sendTemplate(contact.phone, template || 'saludo_inicial_v1', [contact.name]);
      log(`📤 Template enviado a ${contact.name} (${contact.phone})`);
      await delay(1000); // 1 segundo entre envíos
    } catch (e) {
      log(`❌ Error enviando a ${contact.phone}: ${e.message}`);
    }
  }
  log('✅ Campaña completada');
});

// ══════════════════════════════════════════════
// SEGUIMIENTOS AUTOMÁTICOS (cada hora)
// ══════════════════════════════════════════════

setInterval(async () => {
  const due = memory.getDueFollowups();
  if (due.length === 0) return;

  log(`📅 ${due.length} seguimientos pendientes`);
  for (const session of due) {
    try {
      const name = session.name || 'estimado/a';
      const msg = `Hola ${name}, soy Francisco de ILUSTA 😊 ¿Cómo estás? Quería retomar nuestra conversación y ver si puedo ayudarte en algo.`;
      await channels.sendByChannel(session.channel || 'whatsapp', session.phone, msg);
      memory.updateSession(session.phone, { status: 'active', offerLevel: 0, followupDate: null });
      log(`✅ Seguimiento enviado a ${name}`);
    } catch (e) {
      log(`❌ Error en seguimiento a ${session.phone}: ${e.message}`);
    }
  }
}, 60 * 60 * 1000); // cada hora

// ══════════════════════════════════════════════
// WORDPRESS / WOOCOMMERCE
// ══════════════════════════════════════════════

async function getWooCommerceHistory(phone) {
  if (!process.env.WP_URL || !process.env.WP_CONSUMER_KEY) return null;
  try {
    const axios = require('axios');
    const cleanPhone = phone.replace(/\D/g, '');
    const response = await axios.get(`${process.env.WP_URL}/wp-json/wc/v3/orders`, {
      auth: {
        username: process.env.WP_CONSUMER_KEY,
        password: process.env.WP_CONSUMER_SECRET
      },
      params: { search: cleanPhone, per_page: 5 }
    });
    if (!response.data?.length) return null;
    const orders = response.data.map(o =>
      `Pedido #${o.number}: ${o.line_items.map(i => i.name).join(', ')} — $${o.total} (${o.status})`
    ).join('\n');
    return `Historial de compras en ILUSTA:\n${orders}`;
  } catch (e) {
    return null;
  }
}

// ══════════════════════════════════════════════
// INICIO DEL SERVIDOR
// ══════════════════════════════════════════════

app.listen(PORT, () => {
  console.log('\n');
  console.log('╔══════════════════════════════════════╗');
  console.log('║     ILUSTA AI Hub — Servidor activo  ║');
  console.log(`║     Puerto: ${PORT}                      ║`);
  console.log('╚══════════════════════════════════════╝');
  console.log('\n✅ Sistema listo para recibir mensajes');
  console.log(`✅ Asistente: ${process.env.ASSISTANT_NAME || 'Francisco'} de ${process.env.COMPANY_NAME || 'ILUSTA'}`);
  console.log(`✅ Número escalación: ${process.env.FRANCISCO_PHONE || 'No configurado'}`);
  console.log(`✅ Webhook: POST /webhook\n`);
});
