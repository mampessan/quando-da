// Liga o Quando dá ao Firebase: login com Google, lista de e-mails liberados e um adaptador simples para o Firestore.
import { firebaseConfig } from './firebase-config.js';

const V = '13.4.0';
const QD = window.QD;
const gate = (s, i) => QD.gate(s, i);

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  gate('config');
} else {
  boot().catch(err => { console.error(err); gate('error', { msg: 'Não deu para conectar ao servidor.' }); });
}

async function boot() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  auth.languageCode = 'pt';
  const fs = F.getFirestore(app);
  if (firebaseConfig.emulator) { // só para testes locais
    A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    F.connectFirestoreEmulator(fs, '127.0.0.1', 8080);
    window.__qdTestSignIn = (sub, email, name) => A.signInWithCredential(auth, A.GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true, name })));
  }
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const signIn = async () => {
    try { await A.signInWithPopup(auth, provider); }
    catch (e) {
      const msg = e?.code === 'auth/popup-blocked' ? 'O navegador bloqueou a janela de login. Libere pop-ups para este site e tente de novo.'
        : e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request' ? ''
        : e?.code === 'auth/unauthorized-domain' ? 'Este endereço ainda não foi autorizado no Firebase (Authentication > Configurações > Domínios autorizados).'
        : 'Não deu para entrar agora. Tente de novo.';
      gate('signin', { signIn, err: msg });
    }
  };
  const signOut = async () => { await A.signOut(auth); location.reload(); };

  let started = false;
  A.onAuthStateChanged(auth, async u => {
    if (!u) { if (started) location.reload(); else gate('signin', { signIn }); return; }
    if (started) return;
    gate('loading');
    const email = (u.email || '').toLowerCase();
    let member = null;
    try {
      const s = await F.getDoc(F.doc(fs, 'members', email));
      member = s.exists() ? s.data() : null;
    } catch (e) {
      if (e?.code !== 'permission-denied') { gate('error', { msg: 'Não deu para verificar seu acesso.' }); return; }
    }
    if (!member) { gate('denied', { email, signOut }); return; }
    // registra quem é o dono do e-mail, para a tela de acesso mostrar o nome
    if (member.uid !== u.uid || member.name !== (u.displayName || '')) {
      F.updateDoc(F.doc(fs, 'members', email), { uid: u.uid, name: u.displayName || '' }).catch(() => {});
    }
    started = true;
    const admin = member.role === 'admin';
    // quem foi cadastrado pelo admin antes de ter e-mail usa o perfil que já existe (pid)
    const pid = typeof member.pid === 'string' && member.pid ? member.pid : u.uid;
    QD.start({
      db: adapter(F, fs, pid, admin),
      auth: { signOut },
      user: { id: pid, admin, email, name: u.displayName || '' },
    });
  });
}

// O app fala com os dados por doc(path) e collection(name), como no artefato.
function adapter(F, fs, uid, admin) {
  const wrap = snap => ({ docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() })), metadata: { fromCache: snap.metadata.fromCache } });
  return {
    fv: { union: x => F.arrayUnion(x), remove: x => F.arrayRemove(x) },
    doc(path) {
      const ref = F.doc(fs, ...path.split('/'));
      return {
        set: (data, opts) => F.setDoc(ref, data, opts || {}),
        update: data => F.updateDoc(ref, data),
        delete: () => F.deleteDoc(ref),
        get: async () => { const s = await F.getDoc(ref); return { exists: s.exists(), data: () => s.data() }; },
        onSnapshot: (cb, onErr) => F.onSnapshot(ref, s => cb({ exists: s.exists(), data: () => s.data(), fromCache: s.metadata.fromCache }), onErr),
      };
    },
    collection(name) {
      const col = F.collection(fs, name);
      return {
        onSnapshot(cb, onErr) {
          // quem não é admin só pode ler os eventos em que participa ou que criou: duas consultas, juntadas aqui
          if (name === 'events' && !admin) {
            const parts = [null, null];
            const emit = () => {
              if (!parts[0] || !parts[1]) return;
              const m = new Map();
              for (const p of parts) for (const d of p.docs) m.set(d.id, d);
              cb({ docs: [...m.values()], metadata: { fromCache: parts[0].metadata.fromCache || parts[1].metadata.fromCache } });
            };
            const u1 = F.onSnapshot(F.query(col, F.where('people', 'array-contains', uid)), s => { parts[0] = wrap(s); emit(); }, onErr);
            const u2 = F.onSnapshot(F.query(col, F.where('by', '==', uid)), s => { parts[1] = wrap(s); emit(); }, onErr);
            return () => { u1(); u2(); };
          }
          // os grupos: cada um lê só aqueles em que está
          if (name === 'groups' && !admin) return F.onSnapshot(F.query(col, F.where('people', 'array-contains', uid)), s => cb(wrap(s)), onErr);
          return F.onSnapshot(col, s => cb(wrap(s)), onErr);
        },
      };
    },
  };
}
