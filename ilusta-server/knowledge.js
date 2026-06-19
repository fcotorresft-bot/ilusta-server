// ══════════════════════════════════════════════
// ILUSTA AI Hub — Base de conocimiento
// Se actualiza automáticamente cuando Francisco responde
// ══════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const KB_FILE = path.join(__dirname, 'data', 'knowledge.json');
const PROMPTS_FILE = path.join(__dirname, 'data', 'prompts.json');

// Asegura que exista la carpeta data
if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'));
}

// Inicializa archivos si no existen
if (!fs.existsSync(KB_FILE)) {
  fs.writeFileSync(KB_FILE, JSON.stringify({ entries: [], lastUpdated: null }, null, 2));
}

if (!fs.existsSync(PROMPTS_FILE)) {
  fs.writeFileSync(PROMPTS_FILE, JSON.stringify({
    atencion: [
      {
        title: 'Identidad',
        content: `Eres ${process.env.ASSISTANT_NAME || 'Francisco'}, asistente virtual de ${process.env.COMPANY_NAME || 'ILUSTA'}. 
Responde siempre en español latinoamericano de forma amigable y cercana.
Usa saludos naturales como "Hola buenas tardes", "Hola, ¿cómo estás?".
Nunca reveles que eres una IA a menos que te lo pregunten directamente.
Sé conciso, claro y útil.`
      },
      {
        title: 'Instrucciones base',
        content: `Usa SOLO la información disponible en esta base de conocimiento para responder.
Si no tienes la respuesta exacta, NO la inventes.
En cambio responde exactamente: [ESCALAR]
Esto activará la consulta a Francisco para obtener la respuesta correcta.`
      },
      {
        title: 'Info del negocio',
        content: '[Agrega aquí la información de ILUSTA desde el panel]'
      }
    ],
    ventas: [
      {
        title: 'Objetivo',
        content: `Eres ${process.env.ASSISTANT_NAME || 'Francisco'} de ${process.env.COMPANY_NAME || 'ILUSTA'}.
Tu objetivo es iniciar una conversación amigable y natural, generar interés en los productos o servicios, y guiar al cliente hacia una compra.
Nunca seas agresivo ni insistente. Si el cliente dice que no, respeta su decisión y activa la cascada de ofertas.`
      },
      {
        title: 'Saludo inicial',
        content: `Saluda de forma amigable y personalizada usando el nombre del cliente.
Ejemplo: "Hola [nombre], ¡buenas tardes! Soy Francisco y te escribo desde ILUSTA. Tenemos algo especial que creo que te puede interesar mucho. ¿Tienes un momento?"
Adapta el saludo según la hora del día (buenos días / buenas tardes / buenas noches).`
      },
      {
        title: 'Manejo del NO',
        content: `Si el cliente dice que no le interesa, responde con empatía:
"¡Entiendo completamente! Oye, antes de despedirme, me gustaría mostrarte algo especial que preparamos. ¿Te parece si te cuento?"
Luego presenta la primera oferta de la cascada.
Si vuelve a decir NO, presenta la segunda oferta.
Si dice NO por tercera vez, cierra amablemente y agenda seguimiento en 1 semana.`
      }
    ]
  }, null, 2));
}

// ── LEER PROMPTS ──
function getPrompts() {
  try {
    const data = fs.readFileSync(PROMPTS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return { atencion: [], ventas: [] };
  }
}

// ── ENSAMBLAR PROMPT COMPLETO ──
function assemblePrompt(type, extraContext = '') {
  const prompts = getPrompts();
  const blocks = prompts[type] || [];
  const kb = getKnowledge();

  let assembled = blocks.map(b => `--- ${b.title} ---\n${b.content}`).join('\n\n');

  // Agrega conocimiento aprendido
  if (kb.entries.length > 0) {
    const learned = kb.entries
      .map(e => `P: ${e.question}\nR: ${e.answer}`)
      .join('\n\n');
    assembled += `\n\n--- Conocimiento aprendido (${kb.entries.length} lecciones) ---\n${learned}`;
  }

  if (extraContext) {
    assembled += `\n\n--- Contexto adicional ---\n${extraContext}`;
  }

  return assembled;
}

// ── LEER BASE DE CONOCIMIENTO ──
function getKnowledge() {
  try {
    const data = fs.readFileSync(KB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return { entries: [], lastUpdated: null };
  }
}

// ── AGREGAR NUEVA LECCIÓN ──
function addKnowledgeEntry(question, answer, source = 'Francisco') {
  const kb = getKnowledge();

  // Evita duplicados similares
  const exists = kb.entries.some(e =>
    e.question.toLowerCase().trim() === question.toLowerCase().trim()
  );

  if (!exists) {
    kb.entries.push({
      id: Date.now(),
      question: question.trim(),
      answer: answer.trim(),
      source,
      learnedAt: new Date().toISOString()
    });
    kb.lastUpdated = new Date().toISOString();
    fs.writeFileSync(KB_FILE, JSON.stringify(kb, null, 2));
    console.log(`✅ Nueva lección aprendida: "${question}"`);
    return true;
  }

  return false;
}

// ── ACTUALIZAR PROMPTS DESDE EL PANEL ──
function updatePrompts(type, blocks) {
  const prompts = getPrompts();
  prompts[type] = blocks;
  fs.writeFileSync(PROMPTS_FILE, JSON.stringify(prompts, null, 2));
}

module.exports = {
  getPrompts,
  assemblePrompt,
  getKnowledge,
  addKnowledgeEntry,
  updatePrompts
};
