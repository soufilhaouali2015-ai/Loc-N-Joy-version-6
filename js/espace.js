/* ==========================================================================
   Loc'N'Joy — Espace (portail, compte particulier, espace admin)
   Les comptes et les réservations sont enregistrés sur le serveur du site
   (api/index.php) : on les retrouve depuis n'importe quel appareil.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const EUR = n => Math.round(n).toLocaleString('fr-FR') + ' €';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const frDate = s => s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';
  const frWhen = (d, t) => frDate(d) + (t ? ' ' + t.replace(':', 'h') : '');

  /* ======================================================================
     Serveur
  ====================================================================== */
  const API = 'api/index.php';
  async function api(action, data = {}) {
    try {
      const res = await fetch(`${API}?a=${action}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-LNJ': '1' },
        body: JSON.stringify(data),
      });
      const json = await res.json().catch(() => null);
      if (json && typeof json === 'object') return json;
    } catch (_) { /* hors ligne ou pas de serveur */ }
    $('#apiDown').hidden = false;
    return { ok: false, down: true, error: "Connexion au serveur impossible. L'espace fonctionne uniquement sur le site en ligne." };
  }

  let adminList = [];

  /* ======================================================================
     Toast
  ====================================================================== */
  const toast = $('#toast');
  let toastTimer;
  function showToast(html) {
    if (!toast) return;
    toast.innerHTML = html;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 4000);
  }

  /* ======================================================================
     Navigation entre les vues
  ====================================================================== */
  const VIEWS = {
    portal: '#view-portal',
    'client-auth': '#view-client-auth',
    'client-dash': '#view-client-dash',
    'admin-auth': '#view-admin-auth',
    'admin-dash': '#view-admin-dash',
  };

  function show(name) {
    Object.entries(VIEWS).forEach(([k, sel]) => { $(sel).hidden = k !== name; });
    window.scrollTo({ top: 0, behavior: 'auto' });
    const first = $(`${VIEWS[name]} input, ${VIEWS[name]} button`);
    if (first && name.endsWith('auth')) setTimeout(() => first.focus(), 120);
  }

  async function route(target) {
    if (target === 'client') {
      const r = await api('me');
      if (r.ok && r.user) return renderClient(r);
      setTab('login');
      ['#l-email', '#l-pass', '#s-name', '#s-email', '#s-phone', '#s-pass'].forEach(id => { $(id).value = ''; });
      return show('client-auth');
    }
    if (target === 'admin') {
      if (await loadAdmin(true)) return;
      $('#a-user').value = '';
      $('#a-pass').value = '';
      return show('admin-auth');
    }
    show('portal');
  }

  $$('[data-go]').forEach(b => b.addEventListener('click', () => route(b.dataset.go)));

  /* empêche le double envoi d'un formulaire pendant l'attente du serveur */
  async function busy(form, fn) {
    const btn = $('button[type="submit"]', form);
    if (btn) btn.disabled = true;
    try { await fn(); } finally { if (btn) btn.disabled = false; }
  }

  /* ======================================================================
     Compte particulier
  ====================================================================== */
  function setTab(name) {
    $$('.auth-tabs button').forEach(t => {
      const on = t.dataset.tab === name;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on);
    });
    $('#loginForm').hidden = name !== 'login';
    $('#signupForm').hidden = name === 'login';
  }
  $$('.auth-tabs button').forEach(tab =>
    tab.addEventListener('click', () => setTab(tab.dataset.tab)));

  const firstName = u => esc((u.name || '').split(' ')[0] || u.name);

  $('#loginForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.target, async () => {
      const r = await api('login', { email: $('#l-email').value.trim(), pass: $('#l-pass').value });
      if (!r.ok) { showToast(esc(r.error || 'Email ou mot de passe incorrect.')); return; }
      showToast(`Bonjour <b>${firstName(r.user)}</b>, content de vous revoir.`);
      loadClient();
    });
  });

  $('#signupForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.target, async () => {
      const r = await api('signup', {
        name: $('#s-name').value.trim(),
        email: $('#s-email').value.trim(),
        phone: $('#s-phone').value.trim(),
        pass: $('#s-pass').value,
      });
      if (!r.ok) { showToast(esc(r.error || 'Inscription impossible.')); return; }
      showToast('Compte créé. Bienvenue chez <b>Loc\'N\'Joy</b>.');
      loadClient();
    });
  });

  $('#clientLogout').addEventListener('click', async () => {
    await api('logout');
    showToast('Vous êtes déconnecté.');
    route('portal');
  });

  $('#claimForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.target, async () => {
      const ref = $('#claimRef').value.trim().toUpperCase();
      const r = await api('claim', { ref });
      if (!r.ok) { showToast(esc(r.error || 'Référence introuvable.')); return; }
      $('#claimRef').value = '';
      showToast(`Réservation <b>${esc(ref)}</b> ajoutée à votre compte.`);
      loadClient();
    });
  });

  async function loadClient() {
    const r = await api('me');
    if (r.ok && r.user) renderClient(r);
    else route('client');
  }

  function renderClient({ user, reservations }) {
    const list = reservations || [];
    $('#dashName').textContent = (user.name || '').split(' ')[0] || user.name;
    $('#dashEmail').textContent = user.email;

    const today = new Date().toISOString().slice(0, 10);
    const days = list.reduce((s, r) => s + (r.days || 0), 0);

    $('#kTotal').textContent = list.length;
    $('#kUp').textContent = list.filter(r => (r.from || '') >= today && r.status !== 'no').length;
    $('#kDays').textContent = days;
    $('#kKm').textContent = (days * 200).toLocaleString('fr-FR');

    const box = $('#clientRes');
    box.innerHTML = list.length
      ? list.map(resCard).join('')
      : `<div class="empty-state">
           <p>Aucune réservation pour le moment.</p>
           <a href="index.html#flotte" class="btn btn-sm">
             <span class="btn-fill"></span>
             <span class="btn-label"><span>Voir la flotte</span><span aria-hidden="true">Voir la flotte</span></span>
           </a>
         </div>`;
    show('client-dash');
  }

  const STATUS = { wait: ['wait', 'En attente'], ok: ['ok', 'Acceptée'], no: ['no', 'Refusée'], done: ['done', 'Terminée'] };
  const statusOf = (r, admin) => {
    const [cls, label] = STATUS[r.status] || STATUS.wait;
    return [cls, r.status === 'no' && r.auto ? (admin ? 'Refusée (sans réponse)' : 'Refusée') : label];
  };
  let pendingHours = 3;
  /* temps restant avant le refus automatique d'une demande en attente */
  const deadline = r => { const t = Date.parse(r.createdAt || ''); return isNaN(t) ? null : t + pendingHours * 3600e3; };
  const timeLeft = r => {
    const d = deadline(r);
    if (!d) return '';
    const min = Math.max(0, Math.round((d - Date.now()) / 60000));
    return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
  };
  const hhmm = t => new Date(t).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const plural = n => `${n || 0} jour${(n || 0) > 1 ? 's' : ''}`;

  function resCard(r) {
    const [cls, label] = statusOf(r, false);
    return `
      <article class="res-card">
        <div class="res-main">
          <span class="res-ref">${esc(r.id)}</span>
          <h3>${esc(r.car || 'Demande de réservation')}</h3>
          <p class="res-meta">${frWhen(r.from, r.fromTime)} → ${frWhen(r.to, r.toTime)} · ${plural(r.days)} · ${esc(r.pickup || 'Aubervilliers')}</p>
          ${r.options && r.options.length ? `<p class="res-opts">Options : ${esc(r.options.join(', '))}</p>` : ''}
        </div>
        <div class="res-side">
          <span class="badge ${cls}">${label}</span>
          <b class="res-total">${EUR(r.total || 0)}</b>
        </div>
      </article>`;
  }

  /* ======================================================================
     Espace admin
  ====================================================================== */
  let filter = 'all', search = '';

  async function loadAdmin(silent) {
    const r = await api('admin_list');
    if (!r.ok) {
      if (!silent) showToast(esc(r.error || 'Session admin expirée.'));
      if (!$(VIEWS['admin-dash']).hidden) { showToast('Session admin expirée. Reconnectez-vous.'); route('admin'); }
      return false;
    }
    adminList = r.reservations || [];
    pendingHours = r.pendingHours || 3;
    renderSecurity(r.security);
    renderAdmin();
    return true;
  }

  $('#adminForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.target, async () => {
      const r = await api('admin_login', { user: $('#a-user').value.trim(), pass: $('#a-pass').value });
      $('#a-pass').value = '';
      if (!r.ok) {
        showToast(esc(r.error || 'Identifiant ou mot de passe incorrect.'));
        $('#a-pass').focus();
        return;
      }
      if (r.step === 'code') return askCode(r);
      adminIn(r);
    });
  });

  /* étape 2 : code à 6 chiffres envoyé par email */
  function codeStep(on) {
    $('#adminForm').hidden = on;
    $('#adminCodeForm').hidden = !on;
    $('#a-code').value = '';
  }
  function askCode(r) {
    const info = $('#codeInfo');
    info.classList.toggle('warn', !r.sent);
    info.innerHTML = r.sent
      ? `Code envoyé à <b>${esc(r.to)}</b>. Il marche 10&nbsp;minutes.`
      : `L'email n'a pas pu partir depuis l'hébergement. Utilisez votre <b>code de secours</b>, ou réessayez dans une minute.`;
    codeStep(true);
    $('#a-code').focus();
  }
  function adminIn(r) {
    codeStep(false);
    showToast(r.usedBackup ? 'Accès autorisé. Code de secours utilisé : créez-en un nouveau (bouton « Code de secours »).' : 'Accès autorisé.');
    loadAdmin();
  }
  $('#adminCodeForm').addEventListener('submit', e => {
    e.preventDefault();
    busy(e.target, async () => {
      const r = await api('admin_code', { code: $('#a-code').value });
      if (r.ok) return adminIn(r);
      showToast(esc(r.error || 'Code incorrect.'));
      $('#a-code').value = '';
      if (/Recommencez|Reconnectez/.test(r.error || '')) { codeStep(false); $('#a-pass').focus(); }
      else $('#a-code').focus();
    });
  });
  $('#codeResend').addEventListener('click', async () => {
    const r = await api('admin_resend');
    if (r.ok) { askCode(r); showToast(r.sent ? 'Nouveau code envoyé.' : 'L\'email n\'a pas pu partir.'); }
    else {
      showToast(esc(r.error || 'Envoi impossible.'));
      if (/Recommencez/.test(r.error || '')) codeStep(false);
    }
  });
  $('#codeBack').addEventListener('click', () => { codeStep(false); $('#a-pass').focus(); });

  $('#adminBackup').addEventListener('click', async () => {
    if (!confirm('Créer un nouveau code de secours ? L\'ancien ne marchera plus.')) return;
    const pass = prompt('Pour confirmer, tapez votre mot de passe admin :');
    if (!pass) return;
    const r = await api('admin_backup', { pass });
    if (!r.ok) { showToast(esc(r.error || 'Création impossible.')); return; }
    prompt('Votre nouveau code de secours (notez-le sur papier, il ne sera plus affiché) :', r.code);
    loadAdmin(true);
  });

  function renderSecurity(sec) {
    const box = $('#adminSec');
    if (!sec) { box.hidden = true; return; }
    const parts = [];
    if (sec.last) parts.push(`Connexion précédente : ${hhmm(sec.last.at)} (adresse ${esc(sec.last.ip)})`);
    if (sec.fails) parts.push(`<b>${sec.fails} essai${sec.fails > 1 ? 's' : ''} de mot de passe raté${sec.fails > 1 ? 's' : ''}</b> depuis cette connexion`);
    if (sec.noBackup) parts.push('<b>Plus de code de secours</b> : créez-en un (bouton « Code de secours »)');
    box.innerHTML = parts.join(' · ');
    box.classList.toggle('warn', sec.fails > 0 || !!sec.noBackup);
    box.hidden = !parts.length;
  }

  /* l'espace admin se met à jour tout seul chaque minute (nouvelles demandes, comptes à rebours) */
  setInterval(() => {
    if (!$(VIEWS['admin-dash']).hidden && document.visibilityState === 'visible' && detail.hidden) loadAdmin(true);
  }, 60000);

  $('#adminLogout').addEventListener('click', async () => {
    await api('admin_logout');
    showToast('Session admin fermée.');
    route('portal');
  });

  $('#adminPass').addEventListener('click', async () => {
    const old = prompt('Mot de passe actuel :');
    if (!old) return;
    const neu = prompt('Nouveau mot de passe (10 caractères minimum) :');
    if (!neu) return;
    if (prompt('Retapez le nouveau mot de passe :') !== neu) { showToast('Les deux mots de passe ne sont pas identiques.'); return; }
    const r = await api('admin_password', { old, new: neu });
    showToast(r.ok ? 'Mot de passe changé.' : esc(r.error || 'Changement impossible.'));
  });

  $('#adminFilters').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    filter = chip.dataset.f;
    $$('#adminFilters .chip').forEach(c => {
      c.classList.toggle('is-on', c === chip);
      c.setAttribute('aria-selected', c === chip);
    });
    renderRows();
  });

  $('#adminSearch').addEventListener('input', e => {
    search = e.target.value.trim().toLowerCase();
    renderRows();
  });

  function renderAdmin() {
    const all = adminList;
    $('#kpTotal').textContent = all.length;
    $('#kpWait').textContent = all.filter(r => r.status === 'wait').length;
    $('#kpOk').textContent = all.filter(r => r.status === 'ok').length;
    $('#kpRev').textContent = EUR(all.filter(r => r.status === 'ok' || r.status === 'done').reduce((s, r) => s + (r.total || 0), 0));
    renderRows();
    if ($(VIEWS['admin-dash']).hidden) show('admin-dash');
  }

  function filtered() {
    let list = adminList;
    if (filter !== 'all') list = list.filter(r => r.status === filter);
    if (search) list = list.filter(r => [r.name, r.email, r.car, r.id, r.phone].join(' ').toLowerCase().includes(search));
    return list;
  }

  function renderRows() {
    const list = filtered();
    const rows = $('#adminRows');
    $('#adminEmpty').hidden = list.length > 0;
    rows.innerHTML = list.map(r => {
      const [cls, label] = statusOf(r, true);
      const id = esc(r.id);
      const wait = r.imported ? '<span class="sub old">Ancienne demande (importée)</span>'
        : r.status === 'wait' ? `<span class="sub late">Refus auto dans ${timeLeft(r)}</span>` : '';
      return `
      <tr>
        <td><b>${id}</b><span class="sub">${frDate(r.created)}</span></td>
        <td><b>${esc(r.name || '—')}</b><span class="sub">${esc(r.email || '')}</span></td>
        <td>${esc(r.car || '—')}<span class="sub">${esc(r.cat || '')}</span></td>
        <td>${frWhen(r.from, r.fromTime)} → ${frWhen(r.to, r.toTime)}<span class="sub">${plural(r.days)}</span></td>
        <td class="num">${EUR(r.total || 0)}</td>
        <td><span class="badge ${cls}">${label}</span>${wait}</td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-act="view" data-id="${id}" title="Voir le détail" aria-label="Voir le détail">👁</button>
            <button class="icon-btn ok" data-act="ok" data-id="${id}" title="Accepter" aria-label="Accepter">✓</button>
            <button class="icon-btn" data-act="done" data-id="${id}" title="Marquer terminée" aria-label="Marquer terminée">🏁</button>
            <button class="icon-btn danger" data-act="no" data-id="${id}" title="Refuser" aria-label="Refuser">✕</button>
            <button class="icon-btn danger" data-act="del" data-id="${id}" title="Supprimer" aria-label="Supprimer">🗑</button>
          </div>
        </td>
      </tr>`;
    }).join('');
    $$('button[data-act]', rows).forEach(b => b.addEventListener('click', () => action(b.dataset.act, b.dataset.id)));
  }

  async function action(act, id) {
    if (act === 'view') return showDetail(id);
    if (act === 'del') {
      if (!confirm('Supprimer définitivement cette réservation ?')) return;
      const r = await api('admin_delete', { id });
      if (!r.ok) { showToast(esc(r.error || 'Suppression impossible.')); return; }
      showToast('Réservation supprimée.');
      return loadAdmin();
    }
    const labels = { ok: 'acceptée', no: 'refusée', done: 'marquée terminée' };
    const r = await api('admin_update', { id, status: act });
    if (!r.ok) {
      showToast(esc(r.error || 'Modification impossible.'));
      if (/Session/.test(r.error || '')) route('admin');
      return;
    }
    showToast(`Réservation <b>${esc(id)}</b> ${labels[act]}.`);
    loadAdmin();
  }

  /* ---- modale détail ---- */
  const detail = $('#detailModal');
  function closeDetail() { detail.hidden = true; document.body.classList.remove('no-scroll'); }
  $('#detailClose').addEventListener('click', closeDetail);
  $('#detailBackdrop').addEventListener('click', closeDetail);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });

  function info(label, value) {
    return `<div class="d-info"><span>${label}</span><b>${esc(value || '—')}</b></div>`;
  }

  function showDetail(id) {
    const r = adminList.find(x => x.id === id);
    if (!r) return;
    const [cls, label] = statusOf(r, true);
    $('#detailBody').innerHTML = `
      <span class="badge ${cls}">${label}</span>
      <h3 class="modal-title" id="detailTitle">${esc(r.car || 'Demande de réservation')}</h3>
      <p class="d-ref">${esc(r.id)} · reçue le ${r.createdAt ? hhmm(r.createdAt) : frDate(r.created)}${r.imported ? ' · ancienne demande importée depuis les emails' : r.status === 'wait' && deadline(r) ? ` · <b>à traiter avant ${hhmm(deadline(r))}</b>` : ''}</p>
      <div class="d-grid">
        ${info('Client', r.name)}${info('Email', r.email)}
        ${info('Téléphone', r.phone)}${info('Catégorie', r.cat)}
        ${info('Retrait', r.pickup)}${info('Retour', r.dropoff)}
        ${info('Période', frWhen(r.from, r.fromTime) + ' → ' + frWhen(r.to, r.toTime))}
        ${info('Durée', plural(r.days))}${info('Prix par jour', r.price ? EUR(r.price) : '—')}
      </div>
      ${r.options && r.options.length ? `<div class="d-block">${info('Options', r.options.join(', '))}</div>` : ''}
      ${r.notes ? `<div class="d-block">${info('Message du client', r.notes)}</div>` : ''}
      <div class="d-total"><span>Total estimé</span><b>${EUR(r.total || 0)}</b></div>
      <div class="d-actions">
        <button class="btn-ghost ok" data-d="ok">Accepter</button>
        <button class="btn-ghost" data-d="done">Terminer</button>
        <button class="btn-ghost danger" data-d="no">Refuser</button>
      </div>`;
    $$('#detailBody [data-d]').forEach(b => b.addEventListener('click', () => {
      action(b.dataset.d, id);
      closeDetail();
    }));
    detail.hidden = false;
    document.body.classList.add('no-scroll');
    $('#detailClose').focus();
  }

  /* ======================================================================
     Import des anciennes demandes : emails collés, fichiers .mbox / .eml
  ====================================================================== */
  const impModal = $('#importModal');
  let impItems = [];
  const openImport = () => { impModal.hidden = false; document.body.classList.add('no-scroll'); $('#impText').focus(); };
  const closeImport = () => { impModal.hidden = true; document.body.classList.remove('no-scroll'); };
  $('#adminImport').addEventListener('click', openImport);
  $$('[data-imp-close]').forEach(b => b.addEventListener('click', closeImport));
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !impModal.hidden) closeImport(); });

  const LABELS = ['Référence', 'Véhicule', 'Gamme', 'Lieu de départ', 'Adresse de livraison', 'Lieu de retour', 'Frais de retour',
    'Départ', 'Retour', 'Durée', 'Extras', 'Estimation', 'Prénom', 'Nom', 'email', 'Téléphone', 'Message', 'À accepter avant', 'Espace admin']
    .sort((a, b) => b.length - a.length);
  const MONTHS = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'];
  const norm = s => s.normalize('NFC').replace(/[\u00a0\u202f]/g, ' ');

  /* texte d'un ou plusieurs emails → fiches { Référence: …, Véhicule: … } */
  function parseRecords(text, meta = {}) {
    const lines = norm(text).split(/\r?\n/).map(l => l.trim());
    const recs = [];
    let cur = null, key = null;
    const push = () => { if (cur && cur['Référence']) recs.push(Object.assign({ _meta: meta }, cur)); };
    const AFTER_MSG = ['À accepter avant', 'Espace admin', 'Référence'];   // dans un message, seuls ces titres coupent
    const JUNK = /^(répondre|transférer|répondre à tous|reply|forward|.*formsubmit\.co.*|submitted .*|name\s+value)$/i;
    for (const line of lines) {
      if (JUNK.test(line)) continue;
      let hit = null;
      for (const lab of (key === 'Message' ? AFTER_MSG : LABELS)) {
        const low = line.toLowerCase(), l2 = lab.toLowerCase();
        if (low === l2 || low === l2 + ' :' || low === l2 + ':') { hit = [lab, '']; break; }
        if (low.startsWith(l2) && /^(\t|\s*:\s*|\s+)\S/.test(line.slice(lab.length))) { hit = [lab, line.slice(lab.length).replace(/^[\t:\s]+/, '')]; break; }
      }
      if (hit) {
        if (hit[0] === 'Référence' && cur && cur['Référence']) { push(); cur = null; }
        cur = cur || {};
        key = hit[0];
        cur[key] = hit[1];
      } else if (cur && key && line) {
        if (/^(name|value|nom du champ|valeur)$/i.test(line)) continue;
        cur[key] = cur[key] ? cur[key] + (key === 'Message' ? '\n' : ' ') + line : line;
      }
    }
    push();
    return recs;
  }

  const num = v => { const m = String(v || '').replace(/\s/g, '').match(/\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : 0; };
  function frWhenParse(v) {
    const m = norm(String(v || '')).toLowerCase().match(/(\d{1,2})\s+([a-zéûè]+)\.?\s+(\d{4})(?:\s+à\s+(\d{1,2})\s*h\s*(\d{2}))?/);
    if (!m) return ['', ''];
    const mo = MONTHS.findIndex(x => m[2].startsWith(x.slice(0, 3)));
    if (mo < 0) return ['', ''];
    const p = n => String(n).padStart(2, '0');
    return [`${m[3]}-${p(mo + 1)}-${p(m[1])}`, m[4] ? `${p(m[4])}:${m[5]}` : ''];
  }
  /* la référence LNJ-… contient l'heure d'envoi */
  function refTime(ref) {
    const m = /^LNJ-([0-9A-Z]+)[0-9A-Z]{3}$/.exec(ref || '');
    if (!m) return null;
    const t = parseInt(m[1], 36);
    return t > Date.parse('2024-01-01') && t < Date.now() + 864e5 ? new Date(t).toISOString() : null;
  }
  function toItem(f) {
    const ref = String(f['Référence'] || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const veh = String(f['Véhicule'] || '');
    const vm = veh.match(/^(.*?)\s*\((\d+(?:[.,]\d+)?)\s*€/);
    const [from, fromTime] = frWhenParse(f['Départ']);
    const [to, toTime] = frWhenParse(f['Retour']);
    const clean = v => { v = String(v || '').trim(); return v === '—' || v === '-' ? '' : v; };
    const place = clean(f['Lieu de départ']);
    const extras = clean(f['Extras']);
    let notes = clean(f['Message']);
    if (!from && f['Départ']) notes = `Départ : ${f['Départ']} · Retour : ${f['Retour'] || '—'}` + (notes ? `\n${notes}` : '');
    return {
      id: ref,
      createdAt: refTime(ref) || f._meta.date || '',
      car: vm ? vm[1].trim() : veh.trim(), price: vm ? num(vm[2]) : 0, cat: clean(f['Gamme']),
      pickup: /^livraison$/i.test(place) ? `Livraison : ${clean(f['Adresse de livraison'])}` : place,
      dropoff: clean(f['Lieu de retour']),
      from, fromTime, to, toTime,
      days: num(f['Durée']), total: num(f['Estimation']),
      options: extras && !/^aucun/i.test(extras) ? extras.split(/\s*,\s*/) : [],
      name: [clean(f['Prénom']), clean(f['Nom'])].filter(Boolean).join(' '),
      email: clean(f['email']).replace(/^mailto:/i, ''), phone: clean(f['Téléphone']), notes,
    };
  }

  /* ---- lecture des fichiers .mbox / .eml (format des emails) ---- */
  const bytesOf = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  function decodeBody(body, cte, charset) {
    let bytes;
    cte = (cte || '').toLowerCase();
    if (cte.includes('base64')) { try { bytes = bytesOf(atob(body.replace(/[^A-Za-z0-9+/=]/g, ''))); } catch (_) { bytes = bytesOf(body); } }
    else if (cte.includes('quoted-printable')) {
      bytes = bytesOf(body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
    } else bytes = bytesOf(body);
    try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch (_) { return new TextDecoder('utf-8').decode(bytes); }
  }
  function htmlToText(html) {
    html = html.replace(/<\/(td|th)>/gi, '\t').replace(/<\/(tr|p|div|h\d|li)>|<br\s*\/?>/gi, '\n');
    return new DOMParser().parseFromString(html, 'text/html').body.textContent || '';
  }
  function headerOf(head, name) {
    const m = new RegExp('^' + name + ':\\s*(.*(?:\\r?\\n[ \\t].*)*)', 'im').exec(head);
    return m ? m[1].replace(/\r?\n[ \t]+/g, ' ') : '';
  }
  function mimeTexts(raw, depth = 0) {
    const cut = raw.search(/\r?\n\r?\n/);
    if (cut < 0 || depth > 6) return [];
    const head = raw.slice(0, cut), body = raw.slice(cut).replace(/^\r?\n\r?\n/, '');
    const ctype = headerOf(head, 'Content-Type') || 'text/plain';
    const bm = /boundary="?([^";]+)"?/i.exec(ctype);
    if (/multipart\//i.test(ctype) && bm) {
      return body.split('--' + bm[1]).slice(1).flatMap(part => mimeTexts(part.replace(/^\r?\n/, ''), depth + 1));
    }
    if (!/text\/(plain|html)/i.test(ctype)) return [];
    const cs = (/charset="?([^";]+)"?/i.exec(ctype) || [])[1];
    const txt = decodeBody(body, headerOf(head, 'Content-Transfer-Encoding'), cs);
    return [/html/i.test(ctype) ? htmlToText(txt) : txt];
  }
  function parseMailFile(raw) {
    const msgs = /^From /.test(raw) ? raw.split(/\r?\n(?=From \S)/) : [raw];
    const out = [];
    for (let m of msgs) {
      m = m.replace(/^From [^\n]*\n/, '');
      const cut = m.search(/\r?\n\r?\n/);
      const head = cut > 0 ? m.slice(0, cut) : '';
      const d = Date.parse(headerOf(head, 'Date'));
      const meta = { date: isNaN(d) ? '' : new Date(d).toISOString() };
      for (const t of mimeTexts(m)) out.push(...parseRecords(t, meta));
    }
    return out;
  }

  $('#impText').addEventListener('input', () => { $('#impGo').disabled = true; });
  $('#impFile').addEventListener('change', () => { $('#impGo').disabled = true; $('#impResult').textContent = ''; });
  $('#impRead').addEventListener('click', async () => {
    const res = $('#impResult');
    res.textContent = 'Lecture en cours…';
    let recs = parseRecords($('#impText').value);
    for (const file of $('#impFile').files) {
      const raw = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.readAsBinaryString(file); });
      if (/\.json$/i.test(file.name)) { try { recs.push(...JSON.parse(new TextDecoder().decode(bytesOf(raw))).map(x => Object.assign({ _meta: {} }, x))); } catch (_) {} continue; }
      recs.push(...parseMailFile(raw));
    }
    const byId = new Map();
    for (const f of recs) {
      const it = f['Référence'] ? toItem(f) : f;
      if (!it.id) continue;
      const prev = byId.get(it.id);
      // garder la version la plus complète si le même email apparaît deux fois
      if (!prev || Object.values(it).filter(Boolean).length > Object.values(prev).filter(Boolean).length) byId.set(it.id, it);
    }
    impItems = [...byId.values()];
    const known = new Set(adminList.map(r => r.id));
    const fresh = impItems.filter(it => !known.has(it.id));
    if (!impItems.length) {
      res.innerHTML = 'Aucune demande trouvée. Vérifiez que vous avez copié l\'email en entier (avec « Référence LNJ-… »).';
      $('#impGo').disabled = true;
      return;
    }
    res.innerHTML = `<b>${impItems.length} demande${impItems.length > 1 ? 's' : ''} trouvée${impItems.length > 1 ? 's' : ''}</b>`
      + (impItems.length - fresh.length ? `, dont ${impItems.length - fresh.length} déjà dans l'admin` : '')
      + `. ${fresh.length} à ajouter.`
      + `<ul>${impItems.slice(0, 200).map(it => `<li>${esc(it.id)} · ${esc(it.name || '?')} · ${esc(it.car || '?')}${it.from ? ' · ' + frDate(it.from) : ''}${known.has(it.id) ? ' (déjà là)' : ''}</li>`).join('')}</ul>`;
    $('#impGo').disabled = !fresh.length;
  });
  $('#impGo').addEventListener('click', async () => {
    const go = $('#impGo');
    go.disabled = true;
    const items = impItems.map(({ _meta, ...x }) => x);
    const r = await api('admin_import', { items });
    if (!r.ok) { showToast(esc(r.error || 'Import impossible.')); go.disabled = false; if (/Session/.test(r.error || '')) { closeImport(); route('admin'); } return; }
    showToast(`${r.added} ancienne${r.added > 1 ? 's' : ''} demande${r.added > 1 ? 's' : ''} ajoutée${r.added > 1 ? 's' : ''}${r.skipped ? ` (${r.skipped} déjà là)` : ''}.`);
    $('#impText').value = '';
    $('#impFile').value = '';
    $('#impResult').textContent = '';
    impItems = [];
    closeImport();
    loadAdmin(true);
  });

  /* ---- export CSV ---- */
  $('#adminExport').addEventListener('click', () => {
    const list = adminList;
    if (!list.length) { showToast('Aucune réservation à exporter.'); return; }
    const head = ['Reference', 'Recue le', 'Client', 'Email', 'Telephone', 'Voiture', 'Categorie', 'Retrait', 'Retour', 'Du', 'Au', 'Jours', 'Prix jour', 'Total', 'Statut', 'Options', 'Message'];
    const cell = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = list.map(r => [
      r.id, r.created, r.name, r.email, r.phone, r.car, r.cat, r.pickup, r.dropoff,
      r.from + (r.fromTime ? ' ' + r.fromTime : ''), r.to + (r.toTime ? ' ' + r.toTime : ''), r.days, r.price, r.total,
      (STATUS[r.status] || [])[1] || r.status, (r.options || []).join(' | '), r.notes,
    ].map(cell).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `locnjoy-reservations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Export CSV téléchargé.');
  });

  /* ======================================================================
     Chrome commun : logo, horloge, menu, header
  ====================================================================== */
  const logo = $('.brand-file');
  if (logo) {
    logo.addEventListener('load', () => {
      if (logo.naturalWidth > 0) {
        logo.hidden = false;
        $$('.brand-mark, .brand-text').forEach(el => el.remove());
      }
    });
    logo.addEventListener('error', () => logo.remove());
  }

  const clock = $('#clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const tick = () => { clock.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 1000);
  }

  const burger = $('#burger'), menu = $('#menu');
  if (burger && menu) {
    burger.addEventListener('click', () => {
      const open = !menu.classList.contains('open');
      menu.classList.toggle('open', open);
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open);
      document.body.classList.toggle('no-scroll', open);
    });
    $$('#menu a').forEach(a => a.addEventListener('click', () => {
      menu.classList.remove('open');
      burger.classList.remove('open');
      document.body.classList.remove('no-scroll');
    }));
  }

  /* ======================================================================
     Démarrage : on reprend là où l'on s'était arrêté
  ====================================================================== */
  const wanted = new URLSearchParams(location.search).get('espace');
  (async () => {
    const r = await api('me');
    if (r.ok && r.admin && wanted !== 'client') { if (await loadAdmin(true)) return; }
    if (r.ok && r.user && wanted !== 'admin') return renderClient(r);
    if (wanted === 'admin' || wanted === 'client') return route(wanted);
    show('portal');
  })();
})();
