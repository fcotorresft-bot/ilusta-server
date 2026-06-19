// ══════════════════════════════════════════════
// ILUSTA AI Hub — Claude IA (Francisco)
// Motor de inteligencia artificial
// ══════════════════════════════════════════════

const Anthropic = require('@anthropic-ai/sdk');
const { assemblePrompt } = require('./knowledge');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ── RESPONDER MENSAJE DE CLIENTE ──
async function generateResponse(userMessage, history = [], promptType = 'atencion', context = {}) {
  try {
    const systemPrompt = assemblePrompt(promptType, buildContext(context));

    // Construye el historial de mensajes para Claude
    const messages = [
      ...history,
      { role: 'user', content: userMessage }
    ];

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: systemPrompt,
      messages
    });

    const text = response.content[0]?.text || '';
    return text.trim();

  } catch (error) {
    console.error('❌ Error Claude API:', error.message);
    throw error;
  }
}

// ── DETECTAR SI LA IA NO SABE RESPONDER ──
function needsEscalation(response) {
  const triggers = [
    '[ESCALAR]',
    '[escalar]',
    'no tengo información',
    'no cuento con esa información',
    'no tengo acceso a esa información',
    'no puedo responder',
    'consulta al equipo'
  ];
  return triggers.some(t => response.includes(t));
}

// ── DETECTAR SI EL CLIENTE DIJO NO ──
function clientSaidNo(message) {
  const noWords = [
    'no gracias', 'no, gracias', 'no me interesa', 'no interesa',
    'no quiero', 'paso', 'no por ahora', 'tal vez después',
    'no necesito', 'estoy bien', 'no tengo plata', 'no tengo dinero',
    'no puedo', 'no es para mí', 'no me convence'
  ];
  const lower = message.toLowerCase().trim();
  return noWords.some(w => lower.includes(w));
}

// ── DETECTAR SI EL CLIENTE QUIERE COMPRAR ──
function clientWantsToBuy(message) {
  const yesWords = [
    'sí', 'si', 'me interesa', 'quiero', 'lo quiero', 'cómo compro',
    'cómo pago', 'dónde compro', 'lo tomo', 'dale', 'perfecto',
    'me lo llevo', 'cuánto es', 'cómo pedir', 'cómo hacer el pedido'
  ];
  const lower = message.toLowerCase().trim();
  return yesWords.some(w => lower.includes(w));
}

// ── GENERAR RESPUESTA DE PERSUASIÓN CON OFERTA ──
async function generateOfferResponse(offer, clientName, history = []) {
  if (!offer || !offer.prompt) return null;

  const personalizedPrompt = offer.prompt
    .replace(/\[nombre\]/gi, clientName || 'estimado/a')
    .replace(/\[link\]/gi, offer.link || '')
    .replace(/\[url\]/gi, offer.link || '');

  const system = `Eres Francisco de ILUSTA. Tu trabajo es presentar esta oferta especial de forma natural y persuasiva. 
NO seas agresivo. Adapta el tono según la conversación.
Oferta a presentar: ${personalizedPrompt}
Si hay un link, inclúyelo en el mensaje.`;

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      system,
      messages: [
        ...history,
        { role: 'user', content: 'El cliente rechazó la oferta anterior. Presenta la nueva oferta.' }
      ]
    });
    return response.content[0]?.text?.trim() || null;
  } catch (e) {
    // Fallback: usar el prompt tal cual
    return personalizedPrompt;
  }
}

// ── GENERAR MENSAJE DE CIERRE ──
async function generateClosingMessage(clientName) {
  const name = clientName || 'estimado/a';
  return `¡No hay problema ${name}! Cuando quieras estamos aquí para ayudarte. Que tengas un excelente día 😊`;
}

// ── REDACTAR RESPUESTA DE FRANCISCO CON TONO DE IA ──
async function rewordFranciscoAnswer(question, answer, clientName) {
  const system = `Eres Francisco de ILUSTA. Te dieron la respuesta a una pregunta de un cliente.
Redacta la respuesta de forma amigable y natural, como si fuera tuya.
No cambies la información, solo mejora el tono.
Habla en español latinoamericano.`;

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      system,
      messages: [{
        role: 'user',
        content: `Cliente ${clientName} preguntó: "${question}"\nRespuesta a redactar: "${answer}"`
      }]
    });
    return response.content[0]?.text?.trim() || answer;
  } catch (e) {
    return answer; // Fallback: respuesta sin reescribir
  }
}

// ── CONSTRUIR CONTEXTO ADICIONAL ──
function buildContext(ctx = {}) {
  let context = '';
  if (ctx.clientName) context += `Nombre del cliente: ${ctx.clientName}\n`;
  if (ctx.purchaseHistory) context += `Historial de compras: ${ctx.purchaseHistory}\n`;
  if (ctx.channel) context += `Canal: ${ctx.channel}\n`;
  return context;
}

module.exports = {
  generateResponse,
  needsEscalation,
  clientSaidNo,
  clientWantsToBuy,
  generateOfferResponse,
  generateClosingMessage,
  rewordFranciscoAnswer
};
