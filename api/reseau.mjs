// Fonction Node Vercel. Hors du répertoire statique v2/public.
import { testConfig, paymentAction } from '../v2/server/stripe.mjs';
import { activate, provision } from '../v2/server/invitations.mjs';
import { act, snapshot } from '../v2/public/model.mjs';
import { configuration, HttpError, supabase } from '../v2/server/supabase.mjs';

const COOKIE = '__Host-vp-v2';
const MAX_BYTES = 1024 * 1024;
const MAX_ATTEMPTS = 4;
const cookie = (value, seconds) =>
  COOKIE + '=' + value + '; Path=/; Max-Age=' + seconds + '; Secure; HttpOnly; SameSite=Strict';

function session(req) {
  const part = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  return part ? part.slice(COOKIE.length + 1) : null;
}

function checkRequest(req, config) {
  const { host, origin } = req.headers;
  if (req.method !== 'GET' && req.method !== 'POST') throw new HttpError(405, 'Méthode refusée.');
  if (host?.toLowerCase() !== config.host || ((req.method === 'POST' || origin) && origin !== config.origin)) {
    throw new HttpError(403, 'Origine refusée.');
  }
  if (req.method === 'POST' && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new HttpError(415, 'Format JSON requis.');
  }
}

async function actionFrom(req) {
  const tooLarge = new HttpError(413, 'Envoi trop volumineux. Réduisez la taille de la photo.');
  if (Number(req.headers['content-length']) > MAX_BYTES) throw tooLarge;
  try {
    let raw = req.body;
    if (raw === undefined) {
      const parts = [];
      let size = 0;
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size > MAX_BYTES) throw tooLarge;
        parts.push(Buffer.from(chunk));
      }
      raw = Buffer.concat(parts);
    }
    if (Buffer.isBuffer(raw)) raw = raw.toString('utf8');
    if (typeof raw !== 'string') raw = JSON.stringify(raw);
    if (Buffer.byteLength(raw) > MAX_BYTES) throw tooLarge;
    const action = JSON.parse(raw);
    if (typeof action?.type === 'string' && !('actor' in action) && !('role' in action)) return action;
  } catch (error) {
    if (error === tooLarge) throw error;
  }
  throw new HttpError(400, 'Requête incorrecte.');
}

async function processRequest(req, res, db, stripe) {
  const action = req.method === 'POST' ? await actionFrom(req) : null;
  let token = session(req);
  if (action?.type === 'activate') {
    if (token) throw new HttpError(422, 'Déconnectez-vous avant d’utiliser un lien d’activation.');
    return activate(db, action);
  }
  if (action?.type === 'logout') {
    res.setHeader('Set-Cookie', cookie('', 0));
    // La suppression locale reste effective si Auth est momentanément indisponible.
    await db.logout(token).catch(() => {});
    token = null;
  }
  if (action?.type === 'login') res.setHeader('Set-Cookie', cookie('', 0));
  const login = action?.type === 'login' ? await db.login(action.email, action.password) : null;
  if (login) token = login.token;
  if (login) {
    try {
      const { state, actor } = await db.read(await db.identity(token), true);
      const view = snapshot(state, actor);
      res.setHeader('Set-Cookie', cookie(token, login.maxAge));
      return { actor, state: view };
    } catch (error) {
      await db.logout(token).catch(() => {});
      throw error;
    }
  }
  const userId = token === null ? null : await db.identity(token);
  const write = action && !login && action.type !== 'logout';
  if (write && !userId && !['register', 'request'].includes(action.type)) {
    throw new HttpError(401, 'Veuillez vous connecter.');
  }
  if (['checkout', 'syncPayment'].includes(action?.type)) {
    if (!stripe) throw new HttpError(503, 'Le paiement de test est désactivé sur ce pilote.');
    return paymentAction(db, userId, action, stripe);
  }
  let original;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const row = await db.read(userId);
    const { state, actor } = row;
    if (!write) return { actor, state: snapshot(state, actor) };
    if (action.type === 'linkTrainer') {
      if (actor.role !== 'admin') throw new HttpError(422, 'Accès administrateur requis.');
      if (typeof action.email === 'string' && state.requests.some(q => q.accountStatus === 'waiting' &&
          q.email.toLowerCase() === action.email.trim().toLowerCase())) {
        throw new HttpError(422, 'Cette adresse a une candidature en attente d’activation. Ouvrez sa fiche pour actualiser le rattachement.');
      }
      await db.linkTrainer(userId, action.email, action.name);
      const next = await db.read(userId);
      return { actor: next.actor, state: snapshot(next.state, next.actor) };
    }
    original ??= actor;
    if (actor.role !== original.role || actor.trainerId !== original.trainerId) {
      throw new HttpError(403, 'Vos droits ont changé. Reconnectez-vous.');
    }
    const issue = action.type === 'invite';
    const candidate = (issue || (action.type === 'review' && action.decision === 'accepted')) &&
      state.requests.find(q => q.id === action.id && q.type === 'training');
    const prepare = candidate && !candidate.accountStatus;
    let result;
    try {
      if (!issue) result = act(state, action, actor);
    } catch (error) {
      throw new HttpError(422, error?.constructor === Error ? error.message : 'Action non valide.');
    }
    if (issue || prepare) {
      const completed = await provision(db, userId, row, candidate, issue ? action : null);
      if (!completed) continue;
      const { state: saved, actor: current } = completed.row;
      return { id: candidate.id, invitation: completed.invitation, actor: current, state: snapshot(saved, current) };
    }
    if (await db.save(userId, row)) return { id: result.id, actor, state: snapshot(state, actor) };
    // Conflit de révision. On relit tout et on rejoue la validation métier,
    // notamment les places restantes, les doublons et les habilitations.
  }
  throw new HttpError(409, 'Plusieurs modifications simultanées. Actualisez la page et réessayez.');
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Cookie, Origin');
  let trusted = false;
  try {
    const config = configuration(process.env, req.headers.host);
    checkRequest(req, config);
    trusted = true;
    const stripe = testConfig(config, process.env);
    const data = await processRequest(req, res, supabase(config), stripe);
    if (data.actor && data.actor.role !== 'guest') data.state.paymentMode = stripe ? 'test' : 'unavailable';
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (error) {
    const known = error instanceof HttpError;
    res.statusCode = known ? error.status : 503;
    if (res.statusCode === 405) res.setHeader('Allow', 'GET, POST');
    if (trusted && [401, 403].includes(res.statusCode)) res.setHeader('Set-Cookie', cookie('', 0));
    res.end(JSON.stringify({ error: known ? error.message : 'Le service est temporairement indisponible.' }));
  }
}
