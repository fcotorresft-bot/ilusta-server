// ══════════════════════════════════════════════
// ILUSTA AI Hub — Memoria de conversaciones
// Recuerda el hilo de cada cliente por su número
// ══════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const SESSIONS_FILE = path.join(__dirname, 'data', 'sessions.json');
const PENDING_FILE  = path.join(__dirname, 'data', 'pending.json');

if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'));
}
if (!fs.existsSync(SESSIONS_FILE)) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify({}, null, 2));
}
if (!fs.existsSync(PENDING_FILE)) {
  fs.writeFileSync(PENDING_FILE, JSON.stringify({}, null, 2));
}

const MAX_HISTORY = 10; // mensajes a recordar por conversación

// ── LEER SESIONES ──
function getSessions() {
  try {
    return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
  } catch (e) { return {}; }
}

// ── GUARDAR SESIONES ──
function saveSessions(sessions) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
}

// ── OBTENER HISTORIAL DE UN CLIENTE ──
function getHistory(phone) {
  const sessions = getSessions();
  return sessions[phone] || {
    phone,
    name: null,
    channel: 'whatsapp',
    history: [],
    attempts: 0,
    status: 'new', // new | active | no_interest | followup
    lastContact: null,
    offerLevel: 0  // 0=ninguna, 1=oferta1, 2=oferta2, 3=oferta3
  };
}

// ── AGREGAR MENSAJE AL HISTORIAL ──
function addMessage(phone, role, content) {
  const sessions = getSessions();
  if (!sessions[phone]) {
    sessions[phone] = {
      phone,
      name: null,
      channel: 'whatsapp',
      history: [],
      attempts: 0,
      status: 'active',
      lastContact: new Date().toISOString(),
      offerLevel: 0
    };
  }

  sessions[phone].history.push({ role, content, timestamp: new Date().toISOString() });
  sessions[phone].lastContact = new Date().toISOString();
  sessions[phone].status = 'active';

  // Mantiene solo los últimos MAX_HISTORY mensajes
  if (sessions[phone].history.length > MAX_HISTORY) {
    sessions[phone].history = sessions[phone].history.slice(-MAX_HISTORY);
  }

  saveSessions(sessions);
}

// ── ACTUALIZAR DATOS DEL CLIENTE ──
function updateSession(phone, data) {
  const sessions = getSessions();
  if (!sessions[phone]) sessions[phone] = { phone, history: [], attempts: 0, offerLevel: 0 };
  Object.assign(sessions[phone], data);
  saveSessions(sessions);
}

// ── OBTENER HISTORIAL PARA CLAUDE (formato messages) ──
function getClaudeHistory(phone) {
  const session = getHistory(phone);
  return session.history.map(m => ({
    role: m.role,
    content: m.content
  }));
}

// ── PREGUNTAS PENDIENTES (escalación a Francisco) ──
function getPending() {
  try {
    return JSON.parse(fs.readFileSync(PENDING_FILE, 'utf8'));
  } catch (e) { return {}; }
}

function addPending(phone, question, clientName) {
  const pending = getPending();
  pending[phone] = {
    phone,
    clientName,
    question,
    timestamp: new Date().toISOString(),
    status: 'waiting' // waiting | answered | timeout
  };
  fs.writeFileSync(PENDING_FILE, JSON.stringify(pending, null, 2));
}

function resolvePending(phone) {
  const pending = getPending();
  const item = pending[phone];
  delete pending[phone];
  fs.writeFileSync(PENDING_FILE, JSON.stringify(pending, null, 2));
  return item;
}

function getPendingByPhone(phone) {
  const pending = getPending();
  return pending[phone] || null;
}

function getAllPending() {
  return getPending();
}

// ── INCREMENTAR INTENTOS ──
function incrementAttempts(phone) {
  const sessions = getSessions();
  if (!sessions[phone]) sessions[phone] = { phone, history: [], attempts: 0, offerLevel: 0 };
  sessions[phone].attempts = (sessions[phone].attempts || 0) + 1;
  if (sessions[phone].attempts >= parseInt(process.env.MAX_ATTEMPTS || 3)) {
    sessions[phone].status = 'no_interest';
  }
  saveSessions(sessions);
  return sessions[phone].attempts;
}

// ── PROGRAMAR SEGUIMIENTO ──
function scheduleFollowup(phone, days) {
  const followupDate = new Date();
  followupDate.setDate(followupDate.getDate() + days);
  updateSession(phone, {
    status: 'followup',
    followupDate: followupDate.toISOString()
  });
}

// ── OBTENER CONTACTOS PARA SEGUIMIENTO ──
function getDueFollowups() {
  const sessions = getSessions();
  const now = new Date();
  return Object.values(sessions).filter(s =>
    s.status === 'followup' &&
    s.followupDate &&
    new Date(s.followupDate) <= now
  );
}

module.exports = {
  getHistory,
  addMessage,
  updateSession,
  getClaudeHistory,
  addPending,
  resolvePending,
  getPendingByPhone,
  getAllPending,
  incrementAttempts,
  scheduleFollowup,
  getDueFollowups
};
