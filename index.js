// War Table (ST-Fight): simulate fights, duels, battles, social conflicts and Quidditch
// matches, then hand the result to the AI so it narrates the fight in its next reply.
// The simulation engine lives in engine.js and is shared with the War Table web app.

import * as E from './engine.js';

const MODULE = 'st_fight';
const DEFAULTS = { visible: true, collapsed: false, pos: null, tab: 'setup', depth: 0, roster: [], matchups: [], setup: null, last: null };
const ctx = () => SillyTavern.getContext();
const $id = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const newSeed = () => ['ash', 'iron', 'ember', 'frost', 'storm', 'raven', 'oak', 'salt', 'thorn', 'gale', 'cinder', 'wolf'][Math.floor(Math.random() * 12)] + '-' + (100 + Math.floor(Math.random() * 900));
const blankSetup = () => ({ pack: 'medieval', terrain: 0, defender: '', stakes: 'death', title: '', chaos: 30, fate: 0, seed: newSeed(), sides: { A: { name: 'Side A', entries: [] }, B: { name: 'Side B', entries: [] } } });

let settings;
// Panel state that does not need saving.
const view = { savedOpen: false, logOpen: false, edit: null, confirm: null, aiText: '', aiBusy: false, aiNote: '', aiErr: false, importOpen: false, importMsg: '', muName: '', odds: '' };

/* ---------- storage ---------- */

function loadSettings() {
    const all = ctx().extensionSettings;
    all[MODULE] = Object.assign({}, DEFAULTS, all[MODULE] || {});
    settings = all[MODULE];
    if (!Array.isArray(settings.roster)) settings.roster = [];
    if (!Array.isArray(settings.matchups)) settings.matchups = [];
    if (!settings.setup || !settings.setup.sides) settings.setup = blankSetup();
    if (!E.PACKS[settings.setup.pack]) settings.setup.pack = 'medieval';
}
const save = () => ctx().saveSettingsDebounced();

/** This chat's queued fight, or null when no chat is open. */
function chatData() {
    const c = ctx();
    if (!c.getCurrentChatId || !c.getCurrentChatId() || !c.chatMetadata) return null;
    if (!c.chatMetadata[MODULE]) c.chatMetadata[MODULE] = { pending: null };
    return c.chatMetadata[MODULE];
}
const saveChat = () => ctx().saveMetadataDebounced();

/* ---------- profiles ---------- */

const pack = () => E.PACKS[settings.setup.pack] || E.PACKS.medieval;
function resolve(ref) {
    if (!ref) return null;
    if (ref.startsWith('r:')) return settings.roster.find(p => p.id === ref.slice(2)) || null;
    const [, k, i] = ref.split(':');
    return E.PACKS[k] && E.PACKS[k].tpl[+i] || null;
}
const unitW = m => m === 'social' ? 'Local players' : 'Trained';
const strTxt = p => pack().mode === 'sport' ? (p.role || 'any position') : `≈${E.rfmt(E.rating(p))} ${unitW(p.mode)}`;
const findRoster = name => { const n = String(name || '').trim().toLowerCase(); return n ? settings.roster.find(p => p.name.toLowerCase() === n) : null; };

const SD = {
    physical: ['How hard and how accurately they strike. +1 ≈ 10% stronger.', 'How hard they are to hit and how much damage gets through. +1 ≈ 13%.', 'Acts earlier, dodges, can take extra actions. +1 ≈ 10%.', 'Health and stamina. +1 ≈ 7%.', 'Accuracy, parrying, critical hits. +1 ≈ 7%.', 'Nerve: resists fear and control, keeps troops from fleeing.'],
    social: ['How hard their moves land. +1 ≈ 10%.', 'Hard to rattle; blunts attacks. +1 ≈ 13%.', 'Initiative and outmaneuvering. +1 ≈ 10%.', 'Money and reserves to absorb damage. +1 ≈ 7%.', 'Precision and devastating moves. +1 ≈ 7%.', 'Resists pressure; keeps backers loyal.'],
};

/* ---------- the queued result the AI sees ---------- */

function injectionText(p) {
    return `[Fight result from the War Table simulator. The user ran this fight and wants your next reply to narrate it, picking up from their latest message. Follow the outcome, key beats, injuries and losses below; invent the moment-to-moment action, dialogue and detail. Do not mention the simulator, dice, rounds as game terms, or strength numbers.]\n${p.text}`;
}
function applyInjection() {
    const d = chatData();
    ctx().setExtensionPrompt(MODULE, d && d.pending ? injectionText(d.pending) : '', 1 /* IN_CHAT */, Number(settings.depth) || 0, false, 0 /* SYSTEM */);
}
function queueResult() {
    const d = chatData();
    if (!d) { toastr.warning('Open a chat first.'); return; }
    if (!settings.last) return;
    if (d.pending && d.pending.key === settings.last.key) { d.pending = null; toastr.info('Fight removed from the next reply.'); }
    else { d.pending = { key: settings.last.key, title: settings.last.title, text: settings.last.paste, state: 'armed' }; toastr.success('Queued. Write your next message and the AI will narrate the fight in its reply.'); }
    saveChat(); applyInjection(); render();
}

/* ---------- AI setup ---------- */

const stripThink = t => String(t || '').replace(/\$\$/g, ' ').replace(/<(think|thinking|reasoning|thoughts?)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
async function askAI(systemPrompt, prompt) {
    const c = ctx();
    if (typeof c.generateRaw === 'function') {
        try { return stripThink(await c.generateRaw({ systemPrompt, prompt })); }
        catch (e) { if (!(e instanceof TypeError)) throw e; }
        return stripThink(await c.generateRaw(prompt, null, false, false, systemPrompt)); // older SillyTavern
    }
    if (typeof c.generateQuietPrompt === 'function') return stripThink(await c.generateQuietPrompt({ quietPrompt: systemPrompt + '\n\n' + prompt }));
    throw new Error('This version of SillyTavern has no background generation function.');
}
function parseJSON(t) {
    t = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(t); } catch { /* fall through */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('The AI did not return JSON.');
    return JSON.parse(t.slice(a, b + 1));
}

function setupPrompt() {
    const c = ctx();
    const packs = Object.entries(E.PACKS).map(([k, p]) => `- "${k}": ${p.name} (${p.mode}). ${p.note}\n  Terrains: ${p.terrain.map(t => t.n).join(' | ')}\n  Templates: ${p.tpl.map(t => `${t.name} [tier ${t.tier} ${t.kind}${t.role ? ', ' + t.role : ''}]`).join('; ')}`).join('\n');
    const ros = settings.roster.length ? settings.roster.map(p => `- ${p.name} [tier ${p.tier} ${p.kind}, ${p.mode}${p.role ? ', ' + p.role : ''}]${p.notes ? ': ' + p.notes.slice(0, 100) : ''}`).join('\n') : '(empty)';
    return `You set up conflicts for "War Table", a fight simulator used alongside a roleplay. Read the user's request and output ONLY one JSON object: no commentary, no code fences.

OUTPUT FORMAT
{
  "setting": "<setting key>",
  "terrain": "<one terrain name from that setting>",
  "holding": "A" | "B" | "",                 // side defending prepared ground (walls, high ground); "" if neither
  "stakes": "death" | "yield" | "sport",     // yield = fight until someone concedes; sport = friendly bout, tournament or match
  "chaos": 0-100,                            // how much luck matters; 30 is normal
  "title": "short name for the conflict",
  "sides": {
    "A": { "name": "side name", "members": [ MEMBER, ... ] },
    "B": { "name": "side name", "members": [ MEMBER, ... ] }
  },
  "notes": "one or two sentences explaining your setting and tier choices"
}
MEMBER is one of:
  { "roster": "<exact roster name>", "count": 1 }
  { "template": "<exact template name from the chosen setting>", "count": N }
  { "profile": PROFILE, "count": N }          // a new character or unit you create

RULES
- Pick the setting that fits the request's world (a Naruto fight -> "shinobi"). For worlds without their own setting, pick the closest by technology and power style.
- Use a roster entry whenever the request names someone in the roster. The user's own character is "${c.name1 || 'the user'}"; the current character card is "${c.name2 || 'the character'}".
- Use templates for generic troops and minor fighters. Create a PROFILE for every named character not in the roster, rated honestly for their source material and the moment in the story the request implies.
- Counts: 1 for a named individual; realistic numbers for troops and armies.
- Quidditch: each team needs 3 Chasers, 2 Beaters, 1 Keeper and 1 Seeker; give created players a role.
- Boardroom fights, court intrigue and elections use the social setting "corporate" with social profiles.

SETTINGS
${packs}

ROSTER (the user's saved characters)
${ros}

${E.profileSpec()}`;
}

function applyAISetup(j) {
    if (!j || typeof j !== 'object' || !j.sides) throw new Error('The AI reply had no sides.');
    const keys = Object.keys(E.PACKS), want = String(j.setting || '').toLowerCase();
    const k = keys.find(x => x === want) || (want && keys.find(x => E.PACKS[x].name.toLowerCase().includes(want))) || settings.setup.pack;
    const p = E.PACKS[k], tw = String(j.terrain || '').toLowerCase();
    let terrain = p.terrain.findIndex(t => t.n.toLowerCase() === tw);
    if (terrain < 0) terrain = Math.max(0, p.terrain.findIndex(t => tw && (t.n.toLowerCase().includes(tw) || tw.includes(t.n.toLowerCase()))));
    const notes = [], made = [];
    const tplIdx = name => { const n = String(name || '').toLowerCase(); let i = p.tpl.findIndex(t => t.name.toLowerCase() === n); if (i < 0) i = p.tpl.findIndex(t => n && (t.name.toLowerCase().includes(n) || n.includes(t.name.toLowerCase()))); return i; };
    const st = { pack: k, terrain, defender: ['A', 'B'].includes(j.holding) ? j.holding : '', stakes: ['death', 'yield', 'sport'].includes(j.stakes) ? j.stakes : 'death', chaos: Math.max(0, Math.min(100, Math.round(+j.chaos) || 30)), fate: 0, title: String(j.title || '').slice(0, 80), seed: newSeed(), sides: {} };
    for (const S of ['A', 'B']) {
        const side = j.sides[S] || {}, entries = [];
        for (let m of Array.isArray(side.members) ? side.members : []) {
            if (typeof m === 'string') m = { roster: m };
            if (!m || typeof m !== 'object') continue;
            const count = Math.max(1, Math.floor(+m.count || 1));
            if (m.profile && typeof m.profile === 'object') {
                const have = findRoster(m.profile.name);
                if (have) { entries.push({ ref: 'r:' + have.id, count }); notes.push(`Used your saved ${have.name} instead of the AI's version.`); continue; }
                const w = [], np = E.normP(m.profile, w);
                if (!np) continue;
                np.src = 'ai'; settings.roster.push(np); made.push(np.name); entries.push({ ref: 'r:' + np.id, count });
                notes.push(...w);
            } else if (m.roster) {
                const r = findRoster(m.roster);
                if (r) entries.push({ ref: 'r:' + r.id, count });
                else { const i = tplIdx(m.roster); if (i >= 0) entries.push({ ref: `t:${k}:${i}`, count }); else notes.push(`"${m.roster}" is not in your roster and was skipped.`); }
            } else if (m.template) {
                const i = tplIdx(m.template);
                if (i >= 0) entries.push({ ref: `t:${k}:${i}`, count });
                else { const r = findRoster(m.template); if (r) entries.push({ ref: 'r:' + r.id, count }); else notes.push(`Unknown template "${m.template}" was skipped.`); }
            }
        }
        st.sides[S] = { name: String(side.name || `Side ${S}`).slice(0, 60), entries };
    }
    if (!st.sides.A.entries.length || !st.sides.B.entries.length) throw new Error('The AI left a side empty. Try rephrasing the request.');
    settings.setup = st;
    return { notes, made, why: String(j.notes || '') };
}

async function runAISetup() {
    const text = view.aiText.trim();
    if (!text) { toastr.info('Describe the fight first, for example "Orochimaru vs Jiraiya at the river, to the death".'); return; }
    view.aiBusy = true; view.aiNote = 'Asking the AI…'; view.aiErr = false; render();
    const sys = setupPrompt();
    try {
        let raw = await askAI(sys, `Request: ${text}`), j;
        try { j = parseJSON(raw); }
        catch {
            view.aiNote = 'The reply was not clean JSON; asking again…'; render();
            raw = await askAI(sys, `Request: ${text}\n\nYour previous reply could not be parsed. Reply with ONLY the JSON object, starting with { and ending with }.`);
            j = parseJSON(raw);
        }
        const r = applyAISetup(j);
        view.aiNote = [r.why && `AI: ${r.why}`, r.made.length && `New profiles saved to your roster: ${r.made.join(', ')}.`, ...r.notes, 'Review the setup below, then run the fight.'].filter(Boolean).join('\n');
        view.odds = '';
        save();
    } catch (e) {
        console.error('[War Table]', e);
        view.aiNote = `AI setup failed: ${e.message || e}`; view.aiErr = true;
    }
    view.aiBusy = false; render();
}

/* ---------- running fights ---------- */

function runFight(reroll) {
    if (reroll) settings.setup.seed = newSeed();
    try {
        const r = E.simulate(settings.setup, resolve);
        settings.last = { ...r, key: Date.now().toString(36), seed: settings.setup.seed };
        settings.tab = 'result'; save(); render();
    } catch (e) { toastr.error(e.message || String(e)); }
}
let oddsJob = 0;
function estimateOdds() {
    const job = ++oddsJob, N = 40, w = { A: 0, B: 0, n: 0 }, st = JSON.parse(JSON.stringify(settings.setup));
    let i = 0;
    const step = () => {
        if (job !== oddsJob) return;
        const t0 = performance.now();
        try { while (i < N && performance.now() - t0 < 40) { const r = E.simulate({ ...st, seed: st.seed + '#' + i }, resolve); if (r.winner) w[r.winner]++; else w.n++; i++; } }
        catch (e) { view.odds = e.message; render(); return; }
        view.odds = i < N ? `Running… ${i} of ${N}` : `Over ${N} runs: ${st.sides.A.name} ${Math.round(w.A / N * 100)}% · ${st.sides.B.name} ${Math.round(w.B / N * 100)}%${w.n ? ` · no winner ${Math.round(w.n / N * 100)}%` : ''}`;
        const o = $id('wt-odds'); if (o) o.textContent = view.odds;
        if (i < N) setTimeout(step, 0);
    };
    step();
}

/* ---------- panel ---------- */

function buildPanel() {
    if ($id('wt-panel')) return;
    const p = document.createElement('div');
    p.id = 'wt-panel';
    p.innerHTML = `<div class="wt-head" id="wt-head">
        <span class="wt-title"><i class="fa-solid fa-chess-knight"></i> War Table</span>
        <button class="wt-ib" id="wt-queued" title=""><i class="fa-solid fa-scroll"></i></button>
        <button class="wt-ib" id="wt-fold" title="Collapse"><i class="fa-solid fa-minus"></i></button>
        <button class="wt-ib" id="wt-close" title="Hide the panel (reopen it from the magic wand menu)"><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="wt-tabs" id="wt-tabs"><button data-tab="setup">Setup</button><button data-tab="result">Result</button><button data-tab="roster">Roster</button></div>
    <div class="wt-body" id="wt-body"></div>`;
    document.body.append(p);
    p.addEventListener('click', onClick);
    p.addEventListener('change', onChange);
    p.addEventListener('input', onInput);
    p.addEventListener('toggle', e => { if (e.target.classList.contains('wt-saved')) view.savedOpen = e.target.open; if (e.target.classList.contains('wt-log')) view.logOpen = e.target.open; }, true);
    drag($id('wt-head'), p);
    place();
}
function place() {
    const p = $id('wt-panel');
    if (!p) return;
    p.style.display = settings.visible ? '' : 'none';
    p.classList.toggle('wt-folded', !!settings.collapsed);
    const w = p.offsetWidth > 0 && p.offsetWidth <= 460 ? p.offsetWidth : 400, h = p.offsetHeight || 60;
    // Default spot sits left of Lite Tracker's default corner so the two panels don't overlap.
    let { x, y } = settings.pos || { x: innerWidth - w - 332, y: 64 };
    x = Math.max(0, Math.min(x, innerWidth - Math.min(w, 120)));
    y = Math.max(0, Math.min(y, innerHeight - Math.min(h, 44)));
    p.style.left = x + 'px'; p.style.top = y + 'px';
}
function drag(handle, p) {
    handle.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const r = p.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        handle.setPointerCapture(e.pointerId);
        const move = ev => { settings.pos = { x: ev.clientX - dx, y: ev.clientY - dy }; place(); };
        const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); save(); };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
    });
}

function sideStrength(S) { return settings.setup.sides[S].entries.reduce((s, e) => { const p = resolve(e.ref); return s + (p ? E.rating(p) * Math.max(1, +e.count || 1) : 0); }, 0); }
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;

function setupHtml() {
    const st = settings.setup, p = pack(), sp = p.mode === 'sport';
    const side = S => {
        const sd = st.sides[S], n = sd.entries.reduce((s, e) => s + (resolve(e.ref) ? +e.count || 0 : 0), 0);
        const picks = (settings.roster.length ? `<optgroup label="Your roster">${settings.roster.map(r => opt('r:' + r.id, `${r.name} (${sp ? (r.role || E.tierName(r)) : '≈' + E.rfmt(E.rating(r))})`)).join('')}</optgroup>` : '')
            + `<optgroup label="${esc(p.name)} templates">${p.tpl.map((t, i) => opt(`t:${st.pack}:${i}`, `${t.name} (${sp ? t.role : E.TIERS[t.mode][t.tier] + ', ≈' + E.rfmt(E.rating(t))})`)).join('')}</optgroup>`;
        return `<div class="wt-side wt-s${S}">
            <input class="wt-sname" data-f="sname" data-s="${S}" value="${esc(sd.name)}" aria-label="Side ${S} name">
            <ul class="wt-ents">${sd.entries.map((e, i) => { const r = resolve(e.ref); return `<li><span class="wt-en"><b>${esc(r ? r.name : 'Missing profile')}</b><small>${r ? `${esc(E.tierName(r))} · ${esc(strTxt(r))}${!sp && e.count > 1 ? ' each' : ''}` : 'removed from roster'}</small></span><input type="number" min="1" value="${+e.count}" data-f="count" data-s="${S}" data-i="${i}" aria-label="How many"><button class="wt-ib" data-act="rm" data-s="${S}" data-i="${i}" title="Remove"><i class="fa-solid fa-xmark"></i></button></li>`; }).join('') || '<li class="wt-empty">Nobody yet.</li>'}</ul>
            <div class="wt-add"><select data-pick="${S}">${picks}</select><input type="number" min="1" value="1" data-pc="${S}" aria-label="How many"><button class="menu_button" data-act="add" data-s="${S}">Add</button></div>
            <div class="wt-foot">${sp ? `${n} player${n === 1 ? '' : 's'} (a team needs 7) <button class="wt-lnk" data-act="team" data-s="${S}" data-o="0">School team</button> <button class="wt-lnk" data-act="team" data-s="${S}" data-o="4">Pro team</button>` : `${E.fmt(n)} participant${n === 1 ? '' : 's'} · ≈${E.rfmt(sideStrength(S))}`}${sd.entries.length ? ` <button class="wt-lnk" data-act="clear" data-s="${S}">Clear</button>` : ''}</div>
        </div>`;
    };
    const tot = { A: 0, B: 0 };
    for (const S of ['A', 'B']) for (const e of st.sides[S].entries) if (resolve(e.ref)) tot[S] += Math.max(1, +e.count || 1);
    const scale = sp ? 'Match' : tot.A + tot.B <= 6 ? 'Duel' : tot.A + tot.B <= 300 ? 'Skirmish' : 'Battle';
    const a = sideStrength('A'), b = sideStrength('B'), sum = a + b || 1;
    return `<div class="wt-ai">
        <textarea data-f="aiText" rows="2" placeholder="Describe a fight for the AI to set up, e.g. Orochimaru vs Jiraiya at the river, to the death"${view.aiBusy ? ' disabled' : ''}>${esc(view.aiText)}</textarea>
        <div class="wt-row"><button class="menu_button" data-act="ai"${view.aiBusy ? ' disabled' : ''}><i class="fa-solid fa-wand-magic-sparkles"></i> Set up with AI</button><small>Uses your connected model.</small></div>
        ${view.aiNote ? `<p class="wt-note${view.aiErr ? ' wt-err' : ''}">${esc(view.aiNote)}</p>` : ''}
    </div>
    <div class="wt-grid">
        <label>Setting<select data-f="pack">${Object.entries(E.PACKS).map(([k, x]) => opt(k, x.name, st.pack)).join('')}</select></label>
        <label>${sp ? 'Conditions' : p.mode === 'social' ? 'Arena' : 'Terrain'}<select data-f="terrain">${p.terrain.map((t, i) => opt(i, t.n, st.terrain)).join('')}</select></label>
        ${sp ? '' : `<label title="That side gets the terrain's defense bonus.">Holding the ground<select data-f="defender">${opt('', 'Neither', st.defender)}${opt('A', 'Side A', st.defender)}${opt('B', 'Side B', st.defender)}</select></label>
        <label title="To the death: the fallen may die. Until one yields: nobody dies. Friendly or sport: concede early.">Stakes<select data-f="stakes">${opt('death', 'To the death', st.stakes)}${opt('yield', 'Until one yields', st.stakes)}${opt('sport', 'Friendly or sport', st.stakes)}</select></label>`}
    </div>
    <label class="wt-full">Conflict name<input data-f="title" value="${esc(st.title)}" placeholder="Battle of the Ford"></label>
    <div class="wt-sides">${side('A')}${side('B')}</div>
    <div class="wt-mu"><b>${scale} · ${E.fmt(tot.A)} vs ${E.fmt(tot.B)}</b>${sp ? '' : `<div class="wt-vs"><span style="color:var(--wt-a)">≈${E.rfmt(a)}</span><span class="wt-tr"><i style="width:${(a / sum * 100).toFixed(1)}%;background:var(--wt-a)"></i><i style="width:${(b / sum * 100).toFixed(1)}%;background:var(--wt-b)"></i></span><span style="color:var(--wt-b)">≈${E.rfmt(b)}</span></div>`}
        <div class="wt-row"><small id="wt-odds">${esc(view.odds || 'Odds not estimated yet')}</small><button class="wt-lnk" data-act="odds">Estimate odds</button></div></div>
    <div class="wt-grid">
        <label title="How much luck matters.">Chaos <b id="wt-chaosv">${st.chaos}</b><input type="range" min="0" max="100" step="5" value="${st.chaos}" data-f="chaos"></label>
        <label title="Tilt the odds toward a side.">Fate <b id="wt-fatev">${st.fate ? (st.fate > 0 ? 'A +' : 'B +') + Math.abs(st.fate) : 'even'}</b><input type="range" min="-100" max="100" step="10" value="${st.fate}" data-f="fate"></label>
        <label>Seed<span class="wt-row"><input data-f="seed" value="${esc(st.seed)}"><button class="wt-ib" data-act="newseed" title="New seed"><i class="fa-solid fa-dice"></i></button></span></label>
    </div>
    <details class="wt-saved"${view.savedOpen ? ' open' : ''}><summary>Saved matchups (${settings.matchups.length})</summary>
        ${settings.matchups.length ? `<ul class="wt-mlist">${settings.matchups.map((m, i) => `<li><span>${esc(m.name)}</span><button class="wt-lnk" data-act="muload" data-i="${i}">Load</button><button class="wt-lnk" data-act="mudel" data-i="${i}">${view.confirm === 'mu' + i ? 'Confirm' : 'Delete'}</button></li>`).join('')}</ul>` : '<p class="wt-empty">None yet. Save the current setup to reuse it.</p>'}
        <div class="wt-row"><input data-f="muName" placeholder="Name this setup" value="${esc(view.muName)}"><button class="menu_button" data-act="musave">Save</button></div>
    </details>
    <button class="menu_button wt-run" data-act="run"><i class="fa-solid fa-khanda"></i> ${sp ? 'Play match' : 'Run fight'}</button>`;
}

function resultHtml() {
    const r = settings.last;
    if (!r) return '<p class="wt-empty">No fight yet. Set one up and run it.</p>';
    const d = chatData(), queued = d && d.pending && d.pending.key === r.key;
    const col = r.winner === 'A' ? 'var(--wt-a)' : r.winner === 'B' ? 'var(--wt-b)' : 'inherit';
    const bar = (S, c) => `<div class="wt-bar"><span>${esc(r.names[S])}</span><span class="wt-tr"><i style="width:${Math.max(0, Math.min(100, r.frac[S] * 100)).toFixed(1)}%;background:${c}"></i></span><span>${r.barVals ? r.barVals[S] : Math.round(Math.max(0, r.frac[S]) * 100) + '%'}</span></div>`;
    return `<p class="wt-sub">${esc(r.title)} · ${esc(r.scaleL)} · seed ${esc(r.seed)}</p>
    <h3 class="wt-out" style="color:${col}">${esc(r.outcome)}</h3>
    ${bar('A', 'var(--wt-a)')}${bar('B', 'var(--wt-b)')}
    ${r.notes && r.notes.length ? `<p class="wt-note">${r.notes.map(esc).join('<br>')}</p>` : ''}
    <div class="wt-acts">
        <button class="menu_button${queued ? ' wt-on' : ''}" data-act="queue"${d ? '' : ' disabled title="Open a chat first"'}><i class="fa-solid fa-${queued ? 'check' : 'feather'}"></i> ${queued ? (d.pending.state === 'used' ? 'In use for this reply' : 'Queued for next reply') : 'Use in next reply'}</button>
        <button class="menu_button" data-act="copy"><i class="fa-solid fa-copy"></i> Copy</button>
        <button class="menu_button" data-act="reroll"><i class="fa-solid fa-dice"></i> Reroll</button>
    </div>
    <p class="wt-hint">${queued ? (d.pending.state === 'used' ? 'The AI narrated it. Swipes and regenerations still see the fight; it clears when you send your next message. Click the button to clear it now.' : 'Now write your next message, for example "I engage the enemy". The AI will narrate the fight in its reply. Click again to cancel.') : 'Happy with the result? Queue it, then write your next message. The AI narrates the fight in its reply.'}</p>
    <pre class="wt-pre">${esc(r.paste)}</pre>
    <details class="wt-log"${view.logOpen ? ' open' : ''}><summary>Full log</summary><pre class="wt-pre">${esc(r.log)}</pre></details>`;
}

function rosterHtml() {
    if (view.edit) return editHtml();
    const sp = pack().mode === 'sport';
    return `<div class="wt-acts"><button class="menu_button" data-act="new"><i class="fa-solid fa-plus"></i> New</button><button class="menu_button" data-act="imp">Import</button><button class="menu_button" data-act="exp">Export all</button><button class="menu_button" data-act="aip" title="Copy a prompt for making profiles in any AI chat">AI prompt</button></div>
    ${view.importOpen ? `<div class="wt-imp"><textarea data-f="imp" rows="5" placeholder="Paste profile JSON: one profile or a list"></textarea><div class="wt-row"><input type="file" accept=".json,.txt" data-f="impfile"><button class="menu_button" data-act="impgo">Import</button></div>${view.importMsg ? `<p class="wt-note">${esc(view.importMsg)}</p>` : ''}</div>` : ''}
    <ul class="wt-ros">${settings.roster.map(p => `<li>
        <div class="wt-rt"><b>${esc(p.name)}</b><span class="wt-pw">${sp && p.role ? esc(p.role) : '≈' + E.rfmt(E.rating(p))}</span></div>
        <small>Tier ${p.tier} ${esc(E.tierName(p))} · ${p.kind} · ${p.mode}${p.src === 'ai' ? ' · made by AI' : ''}</small>
        ${p.abilities.length || p.traits.length ? `<div class="wt-chips">${p.abilities.map(a => `<span title="${esc(a.tags.join(', '))}">${esc(a.name)} ${a.power}${a.uses ? ' ×' + a.uses : ''}</span>`).join('')}${p.traits.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="wt-row"><button class="wt-lnk" data-act="toA" data-id="${p.id}">To A</button><button class="wt-lnk" data-act="toB" data-id="${p.id}">To B</button><button class="wt-lnk" data-act="edit" data-id="${p.id}">Edit</button><button class="wt-lnk" data-act="dup" data-id="${p.id}">Duplicate</button><button class="wt-lnk" data-act="exp1" data-id="${p.id}">Copy JSON</button><button class="wt-lnk wt-danger" data-act="del" data-id="${p.id}">${view.confirm === p.id ? 'Confirm delete' : 'Delete'}</button></div>
    </li>`).join('') || '<li class="wt-empty">No saved profiles yet. Create your character with New, import JSON, or let the AI setup make them.</li>'}</ul>`;
}

function abRow(a = { name: '', tags: [], power: 5, uses: null }) {
    return `<div class="wt-ab"><input class="an" placeholder="Ability" value="${esc(a.name)}"><input class="at" placeholder="Tags, comma separated" value="${esc(a.tags.join(', '))}"><input class="ap" type="number" min="1" max="10" value="${a.power}" title="Power 1-10"><input class="au" type="number" min="0" placeholder="∞" value="${a.uses || ''}" title="Uses (blank = unlimited)"><button class="wt-ib" data-act="abx" title="Remove"><i class="fa-solid fa-xmark"></i></button></div>`;
}
function editHtml() {
    const p = view.edit.p, m = p.mode;
    return `<form class="wt-edit" onsubmit="return false">
    <h4>${view.edit.isNew ? 'New profile' : 'Edit ' + esc(p.name)}</h4>
    <label>Name<input name="name" value="${esc(p.name)}"></label>
    <div class="wt-grid"><label>Kind<select name="kind">${opt('character', 'Character', p.kind)}${opt('unit', 'Unit (troops)', p.kind)}</select></label>
    <label>Mode<select name="mode">${opt('physical', 'Physical', m)}${opt('social', 'Social', m)}</select></label>
    <label>Quidditch position<select name="role">${opt('', 'Any', p.role)}${E.ROLES.map(r => opt(r, r, p.role)).join('')}</select></label></div>
    <label>Tier<select name="tier">${E.TIERS[m].map((t, i) => opt(i, `${i} · ${t}${pack().guide[i] && (m === 'social') === (pack().mode === 'social') && pack().mode !== 'sport' ? ' — ' + pack().guide[i] : ''}`, p.tier)).join('')}</select></label>
    <div class="wt-stats">${E.STATL[m].map((l, i) => `<label title="${esc(SD[m][i])}">${l}<input type="number" min="1" max="10" name="s${i}" value="${p.stats[E.STATK[i]]}"></label>`).join('')}</div>
    <p class="wt-hint">Stats are relative to the tier: 1 weakest, 5 typical, 10 the best there is. Hover a stat for what it does.</p>
    <div class="wt-live" id="wt-live"></div>
    <b>Abilities</b><div class="wt-abl">${p.abilities.map(abRow).join('')}</div>
    <button class="wt-lnk" data-act="abadd">+ Add ability</button>
    <div class="wt-chips wt-tp">${['AoE', 'Ranged', 'First-strike', 'Finisher', 'Pierce', 'Stun', 'Shield', 'Heal', 'Summon', 'Buff', 'Poison', 'Armor', 'Regen', 'Mobility', 'Flying', 'Fear', 'Inspire', 'Element:fire', 'Weak:fire', 'Immune:fire'].map(t => `<button type="button" data-act="tag">${t}</button>`).join('')}</div>
    <small class="wt-hint">Click a tag to add it to the ability you last edited (or to traits). Power 5 hits about twice as hard as a basic attack.</small>
    <label>Traits (passive tags)<input name="traits" class="at" value="${esc(p.traits.join(', '))}"></label>
    <label>Notes<input name="notes" value="${esc(p.notes)}"></label>
    ${view.edit.msg ? `<p class="wt-note">${esc(view.edit.msg)}</p>` : ''}
    <div class="wt-acts"><button class="menu_button" data-act="esave">Save</button><button class="menu_button" data-act="ecancel">Cancel</button></div>
    </form>`;
}
function readEdit() {
    const f = $id('wt-body').querySelector('.wt-edit');
    const g = n => f.querySelector(`[name="${n}"]`).value;
    return {
        name: g('name'), kind: g('kind'), mode: g('mode'), role: g('role'), tier: +g('tier'), traits: g('traits'), notes: g('notes'),
        stats: Object.fromEntries(E.STATK.map((k, i) => [k, g('s' + i)])),
        abilities: [...f.querySelectorAll('.wt-ab')].map(r => ({ name: r.querySelector('.an').value.trim(), tags: r.querySelector('.at').value, power: r.querySelector('.ap').value, uses: r.querySelector('.au').value })),
    };
}
function updateLive() {
    const el = $id('wt-live');
    if (!el) return;
    const np = E.normP({ ...readEdit(), name: 'x' }, []);
    el.innerHTML = np ? `Strength <b>≈${E.rfmt(E.rating(np))}</b> average ${unitW(np.mode)} in a straight fight` : '';
}

function render() {
    const body = $id('wt-body');
    if (!body) return;
    const d = chatData(), q = $id('wt-queued');
    if (q) {
        const on = !!(d && d.pending);
        q.classList.toggle('wt-armed', on);
        q.title = on ? `"${d.pending.title}" is ${d.pending.state === 'used' ? 'in use for the latest reply' : 'queued for the next reply'}. Click to clear it.` : 'No fight queued for the next reply';
        q.disabled = !on;
    }
    for (const b of $id('wt-tabs').children) b.classList.toggle('wt-cur', b.dataset.tab === settings.tab);
    const keep = body.scrollTop;
    body.innerHTML = settings.tab === 'result' ? resultHtml() : settings.tab === 'roster' ? rosterHtml() : setupHtml();
    body.scrollTop = keep;
    if (view.edit) updateLive();
}

/* ---------- events ---------- */

let lastTagInput = null;
async function copy(text) {
    try { await navigator.clipboard.writeText(text); toastr.success('Copied.'); }
    catch { toastr.warning('Copy was blocked by the browser.'); }
}
function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function doImport(text) {
    let j;
    const raw = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { j = JSON.parse(raw); }
    catch {
        const a = raw.search(/[[{]/), b = Math.max(raw.lastIndexOf(']'), raw.lastIndexOf('}'));
        try { j = JSON.parse(raw.slice(a, b + 1)); } catch { view.importMsg = 'That is not valid JSON.'; return; }
    }
    const arr = Array.isArray(j) ? j : Array.isArray(j.profiles) ? j.profiles : Array.isArray(j.characters) ? j.characters : [j];
    const w = [], ok = [];
    for (const o of arr) { const p = E.normP(o, w); if (p) { if (findRoster(p.name)) w.push(`${p.name}: a profile with this name already exists; both are kept.`); settings.roster.push(p); ok.push(p.name); } }
    view.importMsg = (ok.length ? `Imported ${ok.length}: ${ok.join(', ')}.` : 'Nothing imported.') + (w.length ? '\n' + w.join('\n') : '');
    save();
}
function aiProfilePrompt() {
    return `You are generating character profiles for "War Table", a roleplay conflict simulator. Output ONLY valid JSON (no commentary, no code fences): one object, or an array of objects for several profiles.\n\n${E.profileSpec()}\n\nNow generate: `;
}

function onClick(e) {
    const tab = e.target.closest('[data-tab]');
    if (tab) { settings.tab = tab.dataset.tab; view.confirm = null; save(); render(); return; }
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'wt-close') { settings.visible = false; save(); place(); syncSettingsUi(); return; }
    if (b.id === 'wt-fold') { settings.collapsed = !settings.collapsed; save(); place(); return; }
    if (b.id === 'wt-queued') { const d = chatData(); if (d && d.pending) { d.pending = null; saveChat(); applyInjection(); toastr.info('Cleared the queued fight.'); render(); } return; }
    const act = b.dataset.act, st = settings.setup, S = b.dataset.s, i = +b.dataset.i;
    if (!act) return;
    if (act !== 'del' && act !== 'mudel') view.confirm = null;
    switch (act) {
        case 'ai': runAISetup(); return;
        case 'add': {
            const ref = $id('wt-body').querySelector(`[data-pick="${S}"]`).value, n = Math.max(1, Math.floor(+$id('wt-body').querySelector(`[data-pc="${S}"]`).value || 1));
            if (ref) st.sides[S].entries.push({ ref, count: n });
            break;
        }
        case 'rm': st.sides[S].entries.splice(i, 1); break;
        case 'clear': st.sides[S].entries = []; break;
        case 'team': { const o = +b.dataset.o; st.sides[S].entries = [[o, 3], [o + 1, 2], [o + 2, 1], [o + 3, 1]].map(([x, c]) => ({ ref: `t:quidditch:${x}`, count: c })); break; }
        case 'newseed': st.seed = newSeed(); break;
        case 'odds': estimateOdds(); return;
        case 'run': runFight(false); return;
        case 'reroll': runFight(true); return;
        case 'queue': queueResult(); return;
        case 'copy': if (settings.last) copy(settings.last.paste); return;
        case 'musave': {
            const name = view.muName.trim() || st.title || `${st.sides.A.name} vs ${st.sides.B.name}`;
            const ix = settings.matchups.findIndex(m => m.name.toLowerCase() === name.toLowerCase());
            const m = { name, setup: JSON.parse(JSON.stringify(st)) };
            if (ix >= 0) settings.matchups[ix] = m; else settings.matchups.push(m);
            view.muName = ''; toastr.success(`Saved "${name}".`);
            break;
        }
        case 'muload': settings.setup = JSON.parse(JSON.stringify(settings.matchups[i].setup)); view.odds = ''; break;
        case 'mudel': if (view.confirm === 'mu' + i) { settings.matchups.splice(i, 1); view.confirm = null; } else view.confirm = 'mu' + i; break;
        case 'new': view.edit = { isNew: true, p: { name: '', kind: 'character', mode: pack().mode === 'social' ? 'social' : 'physical', tier: 2, stats: Object.fromEntries(E.STATK.map(k => [k, 5])), abilities: [], traits: [], role: '', notes: '' } }; break;
        case 'edit': { const p = settings.roster.find(x => x.id === b.dataset.id); if (p) view.edit = { isNew: false, p: JSON.parse(JSON.stringify(p)) }; break; }
        case 'dup': { const p = settings.roster.find(x => x.id === b.dataset.id); if (p) { const c = JSON.parse(JSON.stringify(p)); c.id = E.uid(); c.name += ' (copy)'; settings.roster.push(c); } break; }
        case 'del': if (view.confirm === b.dataset.id) { settings.roster = settings.roster.filter(x => x.id !== b.dataset.id); view.confirm = null; } else view.confirm = b.dataset.id; break;
        case 'toA': case 'toB': { const p = settings.roster.find(x => x.id === b.dataset.id); if (p) { st.sides[act.slice(2)].entries.push({ ref: 'r:' + p.id, count: p.kind === 'unit' ? 20 : 1 }); toastr.info(`${p.name} added to side ${act.slice(2)}.`); } break; }
        case 'exp1': { const p = settings.roster.find(x => x.id === b.dataset.id); if (p) copy(JSON.stringify(E.exportP(p), null, 2)); return; }
        case 'exp': if (settings.roster.length) download('war-table-roster.json', JSON.stringify(settings.roster.map(E.exportP), null, 2)); return;
        case 'aip': copy(aiProfilePrompt()); return;
        case 'imp': view.importOpen = !view.importOpen; view.importMsg = ''; break;
        case 'impgo': doImport($id('wt-body').querySelector('[data-f="imp"]').value); break;
        case 'abadd': { const l = $id('wt-body').querySelector('.wt-abl'); l.insertAdjacentHTML('beforeend', abRow()); lastTagInput = l.lastElementChild.querySelector('.at'); l.lastElementChild.querySelector('.an').focus(); return; }
        case 'abx': b.closest('.wt-ab').remove(); updateLive(); return;
        case 'tag': { const t = lastTagInput && lastTagInput.isConnected ? lastTagInput : $id('wt-body').querySelector('[name="traits"]'); const cur = t.value.split(',').map(x => x.trim()).filter(Boolean); if (!cur.includes(b.textContent)) cur.push(b.textContent); t.value = cur.join(', '); updateLive(); return; }
        case 'ecancel': view.edit = null; break;
        case 'esave': {
            const w = [], np = E.normP(readEdit(), w);
            if (!np) { view.edit.msg = 'Give the profile a name.'; render(); return; }
            if (view.edit.isNew) settings.roster.push(np);
            else { np.id = view.edit.p.id; if (view.edit.p.src) np.src = view.edit.p.src; const ix = settings.roster.findIndex(x => x.id === np.id); if (ix >= 0) settings.roster[ix] = np; else settings.roster.push(np); }
            if (w.length) toastr.info(w.join(' '));
            view.edit = null;
            break;
        }
        default: return;
    }
    if (['add', 'rm', 'clear', 'team', 'muload', 'toA', 'toB'].includes(act)) view.odds = '';
    save(); render();
}

function onChange(e) {
    const t = e.target, f = t.dataset.f, st = settings.setup;
    if (view.edit && t.closest('.wt-edit')) {
        if (t.name === 'mode') {
            const r = readEdit(), list = x => String(x || '').split(',').map(v => v.trim()).filter(Boolean);
            view.edit.p = { ...view.edit.p, ...r, traits: list(r.traits), stats: Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, +v || 5])), abilities: r.abilities.map(a => ({ name: a.name, tags: list(a.tags), power: +a.power || 5, uses: +a.uses || null })) };
            render();
        }
        return;
    }
    if (!f) return;
    if (f === 'impfile') { const file = t.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => { const ta = $id('wt-body').querySelector('[data-f="imp"]'); if (ta) ta.value = r.result; }; r.readAsText(file); return; }
    if (f === 'pick') return;
    if (f === 'pack') { st.pack = t.value; st.terrain = 0; view.odds = ''; }
    else if (f === 'terrain') st.terrain = +t.value;
    else if (['defender', 'stakes', 'title', 'seed'].includes(f)) st[f] = t.value.trim ? t.value.trim() : t.value;
    else if (f === 'chaos' || f === 'fate') st[f] = +t.value;
    else if (f === 'sname') st.sides[t.dataset.s].name = t.value.trim() || 'Side ' + t.dataset.s;
    else if (f === 'count') st.sides[t.dataset.s].entries[+t.dataset.i].count = Math.max(1, Math.floor(+t.value || 1));
    else return;
    if (!['title', 'seed', 'sname', 'chaos', 'fate'].includes(f)) view.odds = '';
    save(); render();
}
function onInput(e) {
    const t = e.target, f = t.dataset.f;
    if (f === 'aiText') view.aiText = t.value;
    else if (f === 'muName') view.muName = t.value;
    else if (f === 'chaos') $id('wt-chaosv').textContent = t.value;
    else if (f === 'fate') { const v = +t.value; $id('wt-fatev').textContent = v ? (v > 0 ? 'A +' : 'B +') + Math.abs(v) : 'even'; }
    else if (t.closest('.wt-edit')) { if (t.classList.contains('at')) lastTagInput = t; updateLive(); }
}
document.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('at') && e.target.closest('#wt-panel')) lastTagInput = e.target; });

/* ---------- settings drawer and wand menu ---------- */

function syncSettingsUi() {
    const v = $id('wt-set-visible'), dp = $id('wt-set-depth');
    if (v) v.checked = !!settings.visible;
    if (dp) dp.value = settings.depth;
}
function buildSettings() {
    const host = $id('extensions_settings2') || $id('extensions_settings');
    if (!host || $id('wt-settings')) return;
    const el = document.createElement('div');
    el.id = 'wt-settings';
    el.innerHTML = `<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>War Table</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
    <div class="inline-drawer-content">
        <label class="checkbox_label"><input type="checkbox" id="wt-set-visible"> Show the War Table panel</label>
        <label for="wt-set-depth">Insert a queued fight this many messages from the end of the prompt (0 = after your latest message)</label>
        <input id="wt-set-depth" class="text_pole" type="number" min="0" max="10" step="1">
        <div class="menu_button" id="wt-set-reset">Reset panel position</div>
    </div></div>`;
    host.append(el);
    syncSettingsUi();
    $id('wt-set-visible').addEventListener('change', e => { settings.visible = e.target.checked; save(); place(); });
    $id('wt-set-depth').addEventListener('change', e => { settings.depth = Math.max(0, Math.min(10, Math.trunc(Number(e.target.value)) || 0)); e.target.value = settings.depth; save(); applyInjection(); });
    $id('wt-set-reset').addEventListener('click', () => { settings.pos = null; settings.visible = true; save(); place(); syncSettingsUi(); });
}
function buildMenu() {
    const menu = $id('extensionsMenu');
    if (!menu || $id('wt-menu')) return;
    const item = document.createElement('div');
    item.id = 'wt-menu';
    item.className = 'list-group-item flex-container flexGap5';
    item.innerHTML = '<div class="fa-solid fa-chess-knight extensionsMenuExtensionButton"></div><span>War Table</span>';
    item.addEventListener('click', () => { settings.visible = !settings.visible; if (settings.visible) settings.collapsed = false; save(); place(); syncSettingsUi(); });
    menu.append(item);
}

/* ---------- wiring ---------- */

(function init() {
    loadSettings();
    const c = ctx(), ev = c.eventTypes || c.event_types;
    buildPanel();
    buildSettings();
    buildMenu();
    addEventListener('resize', place);
    setTimeout(() => { buildSettings(); buildMenu(); place(); }, 1500);
    if (ev.APP_READY) c.eventSource.on(ev.APP_READY, () => { buildSettings(); buildMenu(); place(); });
    c.eventSource.on(ev.CHAT_CHANGED, () => { applyInjection(); render(); });
    // A queued fight stays in the prompt through the AI's reply and any swipes of it,
    // and is cleared once the user sends their next message.
    c.eventSource.on(ev.MESSAGE_RECEIVED, (id, type) => {
        const d = chatData(), msg = ctx().chat[id];
        if (d && d.pending && d.pending.state === 'armed' && type !== 'impersonate' && msg && !msg.is_user) { d.pending.state = 'used'; saveChat(); render(); }
    });
    c.eventSource.on(ev.MESSAGE_SENT, () => {
        const d = chatData();
        if (d && d.pending && d.pending.state === 'used') { d.pending = null; saveChat(); applyInjection(); render(); }
    });
    applyInjection();
    render();
})();
