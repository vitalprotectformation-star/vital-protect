// Tests hors réseau. Auth et PostgREST sont remplacés, le modèle est réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../../api/reseau.mjs';
import { today, addYears } from '../public/model.mjs';

const user = crypto.randomUUID();
const trainerId = crypto.randomUUID();
const cookie = '__Host-vp-v2=faux.jeton.local';
const origin = 'https://reseau.example.invalid';
const ref = 'abcdefghijklmnopqrst';
const env = {
  VERCEL_ENV: 'test',
  VP_V2_ENABLED: '1',
  VP_V2_SUPABASE_REF: ref,
  VP_V2_ORIGIN: origin,
  VP_V2_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + crypto.randomUUID(),
  VP_V2_SUPABASE_SECRET_KEY: 'sb_secret_' + crypto.randomUUID()
};
const register = { type: 'register', stageId: 's1', name: 'Test local', email: 'local@example.invalid' };
const login = { type: 'login', email: 'test@example.invalid', password: crypto.randomUUID() };

function setup(t) {
  const before = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  });
  const db = {
    actor: { role: 'trainer', trainerId }, authenticated: true, revision: 1, calls: [],
    state: {
      trainers: [{ id: trainerId, name: 'Profil test', visible: true, email: 'test@example.invalid',
        qualifications: { m1: addYears(today(), 2) } }],
      stages: [{ id: 's1', trainerId, status: 'published', capacity: 1, module: 'm1',
        date: addYears(today(), 1), time: '10:00' }, { id: 's2', trainerId, status: 'draft' }],
      registrations: [{ id: 'r1', stageId: 's1', email: 'prive@example.invalid', status: 'cancelled' }],
      requests: [{ id: 'q1', type: 'contact', email: 'prive@example.invalid', status: 'pending' }]
    }
  };
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { pathname, hostname } = new URL(url);
    const path = pathname.split('/').pop();
    const body = opts.body && JSON.parse(opts.body);
    const rpc = path.startsWith('vp_v2_');
    db.calls.push(path);
    assert.equal(hostname, ref + '.supabase.co');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.apikey, rpc ? env.VP_V2_SUPABASE_SECRET_KEY : env.VP_V2_SUPABASE_PUBLISHABLE_KEY);
    if (rpc) assert.equal(opts.headers.Authorization, undefined);
    if (path === 'token') {
      assert.deepEqual(body, { email: login.email, password: login.password });
      return Response.json({ access_token: 'faux.jeton.local', refresh_token: 'NON_DIVULGUE', expires_in: 3600 });
    }
    if (path === 'user' || path === 'logout') {
      assert.equal(opts.headers.Authorization, 'Bearer faux.jeton.local');
      if (!db.authenticated) return new Response(null, { status: 401 });
      if (path === 'logout') return new Response(null, { status: 204 });
      return Response.json({ id: user, email_confirmed_at: '2025-01-01', user_metadata: { role: 'admin' } });
    }
    assert.ok(body.p_user === null || body.p_user === user);
    const actor = body.p_user ? db.actor : { role: 'guest' };
    if (path === 'vp_v2_read') return Response.json({ actor, revision: String(db.revision), state: db.state });
    assert.equal(path, 'vp_v2_compare_swap');
    if (db.onWrite) db.onWrite();
    if (body.p_revision !== String(db.revision)) return Response.json('conflict');
    if (body.p_actor.role !== db.actor?.role && body.p_user) return Response.json('forbidden');
    assert.deepEqual(body.p_actor, actor);
    db.state = body.p_state;
    db.revision++;
    return Response.json('saved');
  });
  return db;
}

async function request(body, headers = {}, method = body === undefined ? 'GET' : 'POST') {
  const req = { body, method, headers: { host: new URL(origin).host, origin, 'content-type': 'application/json', ...headers } };
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    end(data) { this.data = JSON.parse(data); }
  };
  await handler(req, res);
  assert.match(res.headers['Cache-Control'], /no-store/);
  assert.doesNotMatch(JSON.stringify(res.data), /sb_secret_|faux\.jeton|NON_DIVULGUE/);
  return res;
}

test('désactivation par défaut, en preview et avec la référence historique', async t => {
  const db = setup(t);
  delete process.env.VP_V2_ENABLED;
  assert.equal((await request()).statusCode, 404);
  process.env.VP_V2_ENABLED = '1';
  process.env.VERCEL_ENV = 'preview';
  assert.equal((await request()).statusCode, 404);
  process.env.VERCEL_ENV = 'test';
  process.env.VP_V2_SUPABASE_REF = 'zsraqxzneghkzaozzuci';
  assert.equal((await request()).statusCode, 503);
  assert.equal(db.calls.length, 0);
});

test('refus avant accès aux données des requêtes invalides et des rôles forgés', async t => {
  const db = setup(t);
  assert.equal((await request(register, { origin: 'https://autre.invalid' })).statusCode, 403);
  assert.equal((await request(register, { origin: undefined })).statusCode, 403);
  assert.equal((await request(register, { host: 'autre.invalid' })).statusCode, 403);
  assert.equal((await request(register, { 'content-type': 'text/plain' })).statusCode, 415);
  assert.equal((await request('[')).statusCode, 400);
  assert.equal((await request('x'.repeat(1024 * 1024 + 1))).statusCode, 413);
  assert.equal((await request(undefined, {}, 'PUT')).statusCode, 405);
  assert.equal((await request({ ...register, actor: { role: 'admin' } })).statusCode, 400);
  assert.equal((await request({ type: 'qualify' })).statusCode, 401);
  assert.equal(db.calls.length, 0);
});

test('les visiteurs ne reçoivent ni brouillons ni coordonnées des inscrits', async t => {
  const db = setup(t);
  const { data, statusCode } = await request();
  assert.equal(statusCode, 200);
  assert.deepEqual(data.actor, { role: 'guest' });
  assert.equal(data.state.stages.length, 1);
  assert.equal(data.state.stages[0].remaining, 1);
  assert.deepEqual(data.state.registrations, []);
  assert.deepEqual(data.state.requests, []);
  assert.deepEqual(db.calls, ['vp_v2_read']);
});

test('connexion, relecture Auth, application des droits SQL puis déconnexion', async t => {
  const db = setup(t);
  const signedIn = await request(login);
  assert.equal(signedIn.statusCode, 200);
  assert.deepEqual(signedIn.data.actor, db.actor);
  assert.match(signedIn.headers['Set-Cookie'], /Max-Age=3600; Secure; HttpOnly; SameSite=Strict/);
  assert.equal(signedIn.data.state.registrations.length, 1);
  assert.deepEqual(signedIn.data.state.requests, []);
  const qualify = { type: 'qualify', trainerId, module: 'm2', until: addYears(today(), 2) };
  assert.equal((await request(qualify, { cookie })).statusCode, 422);
  assert.equal(db.revision, 1);
  db.actor = { role: 'admin' };
  const granted = await request(qualify, { cookie });
  assert.equal(granted.statusCode, 200);
  assert.equal(granted.data.state.trainers[0].qualifications.m2, qualify.until);
  assert.equal(granted.data.state.requests.length, 1);
  const out = await request({ type: 'logout' }, { cookie });
  assert.equal(out.data.actor.role, 'guest');
  assert.match(out.headers['Set-Cookie'], /Max-Age=0/);
  assert.equal(db.calls.filter(p => p === 'user').length, 3);
  assert.ok(db.calls.includes('logout'));
});

test('compte non affecté, révocation pendant une écriture et jeton expiré', async t => {
  const db = setup(t);
  db.actor = null;
  assert.equal((await request(login)).statusCode, 403);
  db.actor = { role: 'admin' };
  db.onWrite = () => { db.actor = null; };
  assert.equal((await request({ type: 'process', id: 'q1' }, { cookie })).statusCode, 403);
  assert.equal(db.state.requests[0].status, 'pending');
  db.authenticated = false;
  const denied = await request(register, { cookie });
  assert.equal(denied.statusCode, 401);
  assert.match(denied.headers['Set-Cookie'], /Max-Age=0/);
  assert.equal(db.revision, 1);
});

test('deux inscriptions pour une place, la seconde est refusée après relecture', async t => {
  const db = setup(t);
  db.onWrite = () => {
    db.state.registrations.push({ id: 'r2', stageId: 's1', email: 'autre@example.invalid', status: 'confirmed' });
    db.revision++;
  };
  const res = await request(register);
  assert.equal(res.statusCode, 422);
  assert.match(res.data.error, /place/);
  assert.equal(db.state.registrations.length, 2);
  assert.deepEqual(db.calls, ['vp_v2_read', 'vp_v2_compare_swap', 'vp_v2_read']);
});

test('un conflit indépendant est rejoué en conservant la modification concurrente', async t => {
  const db = setup(t);
  db.onWrite = () => {
    db.state.requests.push({ id: 'q2' });
    db.revision++;
    db.onWrite = null;
  };
  const res = await request(register);
  assert.equal(res.statusCode, 200);
  assert.equal(db.state.requests.length, 2);
  assert.equal(res.data.id, db.state.registrations.at(-1).id);
  assert.equal(res.data.state.stages[0].remaining, 0);
  assert.deepEqual(res.data.state.registrations, []);
  assert.equal(db.revision, 3);
});

test('tentatives bornées et aucune répétition si la confirmation réseau manque', async t => {
  const db = setup(t);
  db.onWrite = () => { db.revision++; };
  assert.equal((await request(register)).statusCode, 409);
  assert.equal(db.calls.filter(p => p === 'vp_v2_compare_swap').length, 4);
  db.onWrite = () => { throw new Error('Détail technique confidentiel'); };
  const failed = await request(register);
  assert.equal(failed.statusCode, 503);
  assert.doesNotMatch(failed.data.error, /confidentiel/);
  assert.equal(db.calls.filter(p => p === 'vp_v2_compare_swap').length, 5);
});

test('une nouvelle base reste vide, puis enregistre une demande sans l’exposer au public', async t => {
  const db = setup(t);
  db.state = { trainers: [], stages: [], registrations: [], requests: [] };
  assert.deepEqual((await request()).data.state, db.state);
  const created = await request({ type: 'request', request: {
    type: 'training', name: 'Test local', email: 'test@example.invalid', modules: ['m2']
  } });
  assert.equal(created.statusCode, 200);
  assert.deepEqual(created.data.state.requests, []);
  assert.equal(db.state.requests[0].id, created.data.id);
  assert.equal(db.state.requests[0].status, 'pending');
});

test('la demande de recyclage est réservée au formateur, sans prolongation automatique', async t => {
  const db = setup(t);
  const previous = structuredClone(db.state.trainers[0].qualifications);
  const body = { type: 'request', request: { type: 'renewal', modules: ['m2'] } };
  assert.equal((await request(body)).statusCode, 422);
  const { statusCode, data } = await request(body, { cookie });
  assert.equal(statusCode, 200);
  assert.equal(data.state.requests.length, 1);
  assert.equal(data.state.requests[0].trainerId, trainerId);
  assert.deepEqual(data.state.requests[0].modules, ['m1']);
  assert.equal(data.state.requests[0].status, 'pending');
  assert.deepEqual(db.state.trainers[0].qualifications, previous);
  assert.equal((await request(body, { cookie })).statusCode, 422);
});

test('pilote réservé au projet, à la branche, à la base et aux hôtes attendus',async()=>{
  const {configuration}=await import('./supabase.mjs');
  const pilot={...env,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'v2-reseau-independant',
    VERCEL_PROJECT_ID:'prj_DUAmyhw9dCGiuCwwZhA9sSM1gYg8',VERCEL_URL:'pilote-vp.vercel.app',
    VERCEL_BRANCH_URL:'branche-vp.vercel.app',SUPABASE_URL:'https://zsraqxzneghkzaozzuci.supabase.co/',
    SUPABASE_SERVICE_ROLE_KEY:'serveur.test.local'};
  assert.ok(configuration(pilot,pilot.VERCEL_URL).pilot);
  assert.ok(configuration(pilot,pilot.VERCEL_BRANCH_URL).pilot);
  assert.throws(()=>configuration(pilot,'autre.vercel.app'));
  for(const opt of [{VERCEL_PROJECT_ID:'autre'},{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},
    {SUPABASE_URL:'https://autre.supabase.co'},{VP_V2_ENABLED:'0'},{SUPABASE_SERVICE_ROLE_KEY:undefined}]){
    assert.throws(()=>configuration({...pilot,...opt},pilot.VERCEL_URL));
  }
});
test('les clés serveur restent sur les appels RPC et le rattachement exige un administrateur',async t=>{
  const db=setup(t);
  const action={type:'linkTrainer',email:'essaI@example.invalid',name:'Formateur essai'};
  assert.equal((await request(action)).statusCode,401);
  assert.equal((await request(action,{cookie})).statusCode,422);
  assert(!db.calls.includes('vp_v2_link_trainer'));
  const pilot={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'v2-reseau-independant',
    VERCEL_PROJECT_ID:'prj_DUAmyhw9dCGiuCwwZhA9sSM1gYg8',VERCEL_URL:'pilote-vp.vercel.app',
    SUPABASE_URL:'https://zsraqxzneghkzaozzuci.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY:'serveur.test.local'};
  const previous={...process.env};
  Object.assign(process.env,pilot);
  t.after(()=>{for(const key of Object.keys(pilot).filter(k=>!(k in env))){
    if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];
  }});
  let links=0;
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert(url.startsWith(pilot.SUPABASE_URL+'/'));
    if(url.endsWith('/user')){
      assert.equal(opts.headers.apikey,env.VP_V2_SUPABASE_PUBLISHABLE_KEY);
      assert.equal(opts.headers.Authorization,'Bearer faux.jeton.local');
      return Response.json({id:user,email_confirmed_at:'2025-01-01'});
    }
    assert.equal(opts.headers.Authorization,'Bearer serveur.test.local');
    if(url.endsWith('/vp_v2_read'))return Response.json({actor:{role:'admin'},state:db.state,revision:'2'});
    assert(url.endsWith('/vp_v2_link_trainer'));
    assert.deepEqual(JSON.parse(opts.body),{p_admin:user,p_name:action.name,p_email:'essai@example.invalid'});
    return Response.json(++links===1?'linked':'exists');
  });
  const headers={host:pilot.VERCEL_URL,origin:'https://'+pilot.VERCEL_URL,cookie};
  assert.equal((await request(action,headers)).statusCode,200);
  assert.equal((await request(action,headers)).statusCode,422);
  assert.equal(links,2);
});
