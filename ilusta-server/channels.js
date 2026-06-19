// ══════════════════════════════════════════════
// ILUSTA AI Hub — Instagram + Facebook Messenger
// Misma lógica que WhatsApp, diferente canal
// ══════════════════════════════════════════════

const axios = require('axios');

const GRAPH_URL = 'https://graph.facebook.com/v18.0';

// ══════════════════════════════════════════════
// INSTAGRAM — Direct Messages
// ══════════════════════════════════════════════

async function sendInstagramMessage(recipientId, text) {
  if (!process.env.IG_ACCESS_TOKEN || !process.env.IG_PAGE_ID) {
    console.warn('⚠️  Instagram no configurado — agrega IG_ACCESS_TOKEN e IG_PAGE_ID en variables');
    return null;
  }
  try {
    const response = await axios.post(
      `${GRAPH_URL}/${process.env.IG_PAGE_ID}/messages`,
      {
        recipient: { id: recipientId },
        message:   { text }
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.IG_ACCESS_TOKEN}`,
          'Content-Type':  'application/json'
        }
      }
    );
    console.log(`✅ Instagram — Mensaje enviado a ${recipientId}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Instagram — Error enviando a ${recipientId}:`, error.response?.data || error.message);
    throw error;
  }
}

// Parsea un webhook entrante de Instagram
function parseInstagramWebhook(body) {
  try {
    const entry   = body.entry?.[0];
    const message = entry?.messaging?.[0];
    if (!message?.message?.text) return null;

    return {
      channel:     'instagram',
      from:        message.sender.id,
      name:        'Cliente Instagram',
      text:        message.message.text,
      messageId:   message.message.mid,
      timestamp:   message.timestamp
    };
  } catch (e) {
    return null;
  }
}

// ══════════════════════════════════════════════
// FACEBOOK MESSENGER
// ══════════════════════════════════════════════

async function sendFacebookMessage(recipientId, text) {
  if (!process.env.FB_ACCESS_TOKEN || !process.env.FB_PAGE_ID) {
    console.warn('⚠️  Facebook Messenger no configurado — agrega FB_ACCESS_TOKEN y FB_PAGE_ID en variables');
    return null;
  }
  try {
    const response = await axios.post(
      `${GRAPH_URL}/me/messages`,
      {
        recipient: { id: recipientId },
        message:   { text }
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.FB_ACCESS_TOKEN}`,
          'Content-Type':  'application/json'
        },
        params: { access_token: process.env.FB_ACCESS_TOKEN }
      }
    );
    console.log(`✅ Facebook — Mensaje enviado a ${recipientId}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Facebook — Error enviando a ${recipientId}:`, error.response?.data || error.message);
    throw error;
  }
}

// Parsea un webhook entrante de Facebook Messenger
function parseFacebookWebhook(body) {
  try {
    const entry   = body.entry?.[0];
    const message = entry?.messaging?.[0];
    if (!message?.message?.text) return null;

    return {
      channel:   'facebook',
      from:      message.sender.id,
      name:      'Cliente Facebook',
      text:      message.message.text,
      messageId: message.message.mid,
      timestamp: message.timestamp
    };
  } catch (e) {
    return null;
  }
}

// ══════════════════════════════════════════════
// DETECTOR DE CANAL
// Recibe el body del webhook y detecta de qué
// canal viene el mensaje automáticamente
// ══════════════════════════════════════════════

function detectChannel(body) {
  // WhatsApp tiene entry[0].changes
  if (body.entry?.[0]?.changes) return 'whatsapp';

  // Instagram y Facebook tienen entry[0].messaging
  if (body.entry?.[0]?.messaging) {
    const pageId = body.entry?.[0]?.id;
    // Si el page ID coincide con Instagram
    if (process.env.IG_PAGE_ID && pageId === process.env.IG_PAGE_ID) return 'instagram';
    // Si coincide con Facebook
    if (process.env.FB_PAGE_ID && pageId === process.env.FB_PAGE_ID) return 'facebook';
    // Por defecto asume Facebook si tiene messaging
    return 'facebook';
  }

  return null;
}

// ══════════════════════════════════════════════
// ENVIAR POR CUALQUIER CANAL
// Usa el canal correcto según el origen del mensaje
// ══════════════════════════════════════════════

async function sendByChannel(channel, recipientId, text) {
  switch (channel) {
    case 'whatsapp':
      const wa = require('./whatsapp');
      return await wa.sendMessage(recipientId, text);

    case 'instagram':
      return await sendInstagramMessage(recipientId, text);

    case 'facebook':
      return await sendFacebookMessage(recipientId, text);

    default:
      console.warn(`⚠️  Canal desconocido: ${channel}`);
      return null;
  }
}

// ══════════════════════════════════════════════
// NOMBRE LEGIBLE DEL CANAL
// ══════════════════════════════════════════════

function channelLabel(channel) {
  const labels = {
    whatsapp:  'WhatsApp',
    instagram: 'Instagram',
    facebook:  'Facebook Messenger'
  };
  return labels[channel] || channel;
}

module.exports = {
  sendInstagramMessage,
  sendFacebookMessage,
  parseInstagramWebhook,
  parseFacebookWebhook,
  detectChannel,
  sendByChannel,
  channelLabel
};
