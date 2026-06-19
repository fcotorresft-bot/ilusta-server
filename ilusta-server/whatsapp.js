// ══════════════════════════════════════════════
// ILUSTA AI Hub — WhatsApp Business API
// Envío y recepción de mensajes
// ══════════════════════════════════════════════

const axios = require('axios');

const WA_URL = 'https://graph.facebook.com/v18.0';

// ── ENVIAR MENSAJE DE TEXTO ──
async function sendMessage(to, text) {
  try {
    const response = await axios.post(
      `${WA_URL}/${process.env.WA_PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: to,
        type: 'text',
        text: { body: text }
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.WA_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(`✅ Mensaje enviado a ${to}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Error enviando mensaje a ${to}:`, error.response?.data || error.message);
    throw error;
  }
}

// ── ENVIAR MENSAJE CON TEMPLATE APROBADO (campaña masiva) ──
async function sendTemplate(to, templateName, params = []) {
  try {
    const components = params.length > 0 ? [{
      type: 'body',
      parameters: params.map(p => ({ type: 'text', text: p }))
    }] : [];

    const response = await axios.post(
      `${WA_URL}/${process.env.WA_PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'es_LA' },
          components
        }
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.WA_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
    console.log(`✅ Template enviado a ${to}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Error enviando template a ${to}:`, error.response?.data || error.message);
    throw error;
  }
}

// ── MARCAR MENSAJE COMO LEÍDO ──
async function markAsRead(messageId) {
  try {
    await axios.post(
      `${WA_URL}/${process.env.WA_PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.WA_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
  } catch (error) {
    // No crítico si falla
    console.warn('No se pudo marcar como leído:', error.message);
  }
}

// ── OBTENER INFO DE UN CONTACTO ──
async function getContactInfo(phone) {
  try {
    const response = await axios.get(
      `${WA_URL}/${process.env.WA_BUSINESS_ACCOUNT_ID}/contacts`,
      {
        params: { phone },
        headers: { 'Authorization': `Bearer ${process.env.WA_ACCESS_TOKEN}` }
      }
    );
    return response.data;
  } catch (e) {
    return null;
  }
}

// ── PARSEAR WEBHOOK ENTRANTE ──
function parseWebhook(body) {
  try {
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (!value?.messages?.length) return null;

    const message = value.messages[0];
    const contact = value.contacts?.[0];

    return {
      messageId: message.id,
      from: message.from,         // número del cliente
      name: contact?.profile?.name || 'Cliente',
      type: message.type,
      text: message.text?.body || '',
      timestamp: message.timestamp
    };
  } catch (e) {
    return null;
  }
}

// ── VERIFICAR SI ES FRANCISCO (número personal) ──
function isFrancisco(phone) {
  const franciscoPhone = process.env.FRANCISCO_PHONE?.replace(/\D/g, '');
  const cleanPhone = phone?.replace(/\D/g, '');
  return franciscoPhone && cleanPhone && (
    cleanPhone === franciscoPhone ||
    cleanPhone === '56' + franciscoPhone ||
    cleanPhone.endsWith(franciscoPhone)
  );
}

module.exports = {
  sendMessage,
  sendTemplate,
  markAsRead,
  getContactInfo,
  parseWebhook,
  isFrancisco
};
