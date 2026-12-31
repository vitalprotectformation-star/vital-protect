// Ce module reste côté serveur. Les paramètres du site historique ne servent
// jamais à construire une URL ni à fournir une clé de repli.
const EXCLUDED_PROJECT = 'zsraqxzneghkzaozzuci';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const unavailable = 'Le service est temporairement indisponible. Réessayez plus tard.';
const invalidSession = 'Session expirée. Veuillez vous reconnecter.';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function configuration(env) {
  if (env.VP_V2_ENABLED !== '1' || env.VERCEL_ENV === 'preview') {
    throw new HttpError(404, 'Service indisponible.');
  }
  const ref = env.VP_V2_SUPABASE_REF || '';
  const origin = env.VP_V2_ORIGIN || '';
  const publishable = env.VP_V2_SUPABASE_PUBLISHABLE_KEY || '';
  const secret = env.VP_V2_SUPABASE_SECRET_KEY || '';
  const site = URL.canParse(origin) ? new URL(origin) : null;
  const legacyUrls = [env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL, env.VITE_SUPABASE_URL];
  if (!site || site.protocol !== 'https:' || site.origin !== origin ||
      !/^[a-z]{20}$/.test(ref) || ref === EXCLUDED_PROJECT ||
      legacyUrls.some(url => url && url.toLowerCase().includes(ref)) ||
      !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishable) ||
      !/^sb_secret_[A-Za-z0-9_-]+$/.test(secret) ||
      secret === env.SUPABASE_SERVICE_ROLE_KEY || secret === env.SUPABASE_SECRET_KEY) {
    throw new HttpError(503, unavailable);
  }
  return { origin, host: site.host, base: 'https://' + ref + '.supabase.co', publishable, secret };
}

export function validSession(value) {
  return typeof value === 'string' && value.length < 3900 &&
    /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

// Les seules destinations sont les routes Auth et les deux RPC du projet V2.
// La clé secrète sert uniquement pour PostgREST, jamais pour la connexion.
export function supabase(config) {
  async function call(path, { body, token, rpc = false } = {}) {
    const headers = { apikey: rpc ? config.secret : config.publishable, Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(config.base + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 429) throw new HttpError(429, 'Trop de tentatives. Veuillez patienter.');
    if (!res.ok) {
      if (!rpc && [400, 401, 403, 422].includes(res.status)) {
        throw new HttpError(401, token ? invalidSession : 'Connexion impossible. Vérifiez vos identifiants.');
      }
      throw new HttpError(503, unavailable);
    }
    if (res.status === 204 || path.startsWith('/auth/v1/logout')) return;
    return res.json();
  }

  return {
    async login(email, password) {
      if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
          typeof password !== 'string' || !password || password.length > 1024) {
        throw new HttpError(400, 'Indiquez votre adresse e-mail et votre mot de passe.');
      }
      const result = await call('/auth/v1/token?grant_type=password', {
        body: { email: email.trim(), password }
      });
      const maxAge = Math.min(3600, Math.floor(Number(result?.expires_in)));
      if (!validSession(result?.access_token) || !(maxAge > 0)) throw new HttpError(503, unavailable);
      // Aucun jeton de renouvellement n’est conservé.
      return { token: result.access_token, maxAge };
    },

    async identity(token) {
      if (!validSession(token)) throw new HttpError(401, invalidSession);
      const user = await call('/auth/v1/user', { token });
      if (!UUID.test(user?.id) || !user.email_confirmed_at || user.is_anonymous) {
        throw new HttpError(401, invalidSession);
      }
      return user.id;
    },

    async logout(token) {
      if (!validSession(token)) return;
      await call('/auth/v1/logout?scope=local', { token, body: {} });
    },

    async read(userId) {
      const row = await call('/rest/v1/rpc/vp_v2_read', { rpc: true, body: { p_user: userId } });
      if (!row || typeof row !== 'object') throw new HttpError(503, unavailable);
      if (!row.actor && userId) throw new HttpError(403, 'Aucun accès actif pour ce compte.');
      const { role, trainerId } = row.actor || {};
      if (!userId && role !== 'guest' ||
          userId && role !== 'admin' && !(role === 'trainer' && UUID.test(trainerId)) ||
          !/^\d+$/.test(row.revision) ||
          !['trainers', 'stages', 'registrations', 'requests'].every(key => Array.isArray(row.state?.[key]))) {
        throw new HttpError(503, unavailable);
      }
      const actor = role === 'trainer' ? { role, trainerId } : { role };
      return { actor, state: row.state, revision: row.revision };
    },

    async save(userId, { actor, state, revision }) {
      // Ne pas rejouer un POST après une coupure réseau. Seul un conflit
      // explicitement confirmé par le serveur autorise une nouvelle tentative.
      let result;
      try {
        result = await call('/rest/v1/rpc/vp_v2_compare_swap', {
          rpc: true, body: { p_user: userId, p_actor: actor, p_revision: revision, p_state: state }
        });
      } catch {
        result = null;
      }
      if (result === 'forbidden') throw new HttpError(403, 'Vos droits ont changé. Reconnectez-vous.');
      if (result === 'conflict') return false;
      if (result === 'saved') return true;
      throw new HttpError(503, 'Enregistrement non confirmé. Actualisez la page avant de réessayer.');
    }
  };
}
