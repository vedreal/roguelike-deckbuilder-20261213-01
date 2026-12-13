// ASHEN LEDGER — browser UI. All rules live in engine.js; this file renders
// state, routes clicks/keys into engine actions, and paints the atmosphere
// (ember particles, floating damage numbers, synthesized sound).
import * as E from './engine.js';

const app = document.getElementById('app');
const fxLayer = document.getElementById('fx');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);

let run = null;               // engine state
let screen = 'title';         // title | game (run.screen decides the rest)
let heroPick = 'archivist';
let selectedCard = null;      // hand index awaiting a target
let showDeck = false;
let muted = false;
let lastFxSeen = 0;

// ---------- sound: tiny synthesized blips, no assets ----------
let audio = null;
function beep(freq, dur = 0.09, type = 'triangle', gain = 0.06) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration */ }
}
const sfx = {
  card: () => beep(660, .07), hit: () => beep(160, .13, 'sawtooth', .07),
  block: () => beep(320, .1, 'square', .04), gold: () => { beep(990, .08); setTimeout(() => beep(1320, .1), 70); },
  hurt: () => beep(110, .18, 'sawtooth', .08), win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .16), i * 110)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, .2), i * 140)),
  click: () => beep(520, .05),
};

// ---------- ember particles on the background canvas ----------
const bg = document.getElementById('bg'), bctx = bg.getContext('2d');
let embers = [];
function sizeBg() { bg.width = innerWidth; bg.height = innerHeight; }
addEventListener('resize', sizeBg); sizeBg();
for (let i = 0; i < 90; i++) embers.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: .0006 + Math.random() * .0018, sway: Math.random() * 6.28 });
(function paintEmbers(t) {
  requestAnimationFrame(paintEmbers);
  bctx.clearRect(0, 0, bg.width, bg.height);
  for (const p of embers) {
    p.y -= p.v; p.x += Math.sin(t / 900 + p.sway) * .00035;
    if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
    const tw = .45 + .55 * Math.abs(Math.sin(t / 500 + p.sway));
    bctx.beginPath();
    bctx.arc(p.x * bg.width, p.y * bg.height, p.r, 0, 6.29);
    bctx.fillStyle = `rgba(255,${140 + Math.floor(70 * tw)},50,${.75 * tw})`;
    bctx.shadowColor = '#ff7a2f'; bctx.shadowBlur = 9; bctx.fill(); bctx.shadowBlur = 0;
  }
})(0);

// ---------- helpers ----------
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function cardHTML(card, opts = {}) {
  const d = E.cardDef(card);
  const cant = opts.cant ? ' cant' : '';
  const sel = opts.sel ? ' sel' : '';
  const rot = opts.rot ? ` style="transform:rotate(${opts.rot}deg) translateY(${Math.abs(opts.rot) * 2.2}px)"` : '';
  return `<div class="card ${d.type} ${d.rarity}${cant}${sel}" ${opts.attrs || ''}${rot} title="${esc(d.text)}">
    <div class="cost">${d.cost}</div><div class="cicon">${d.icon}</div>
    <h4>${esc(d.name)}${card.up ? '+' : ''}</h4>
    <div class="ctype">${d.type} · ${d.rarity}</div><p>${esc(d.text)}</p>
    ${opts.key ? `<div class="key">[${opts.key}]</div>` : ''}</div>`;
}
function topbar() {
  if (!run) return '';
  const relics = run.relics.map(id => `<div class="relic" title="${esc(E.RELICS[id].name)}: ${esc(E.RELICS[id].text)}">${E.RELICS[id].icon}</div>`).join('');
  return `<div class="topbar"><div class="logo">📖 ASHEN LEDGER</div>
    <div class="stat">${E.HEROES[run.hero].icon} ${esc(E.HEROES[run.hero].name)}</div>
    <div class="stat">❤ <b>${run.hp}</b>/${run.maxHp}</div>
    <div class="stat">🪙 <b>${run.gold}</b></div>
    <div class="stat">Act ${run.act} · Floor ${run.floor} — ${esc(E.actName(run.act))}</div>
    <button class="iconbtn" data-act="deck">🂠 Deck (${run.deck.length})</button>
    <div class="relics">${relics}</div>
    <button class="iconbtn" data-act="mute">${muted ? '🔇' : '🔊'}</button>
    <button class="iconbtn" data-act="quit">✕ Run</button></div>`;
}
function announce() {
  if (!run) { status.textContent = 'Ashen Ledger title screen.'; return; }
  status.textContent = `Act ${run.act}, floor ${run.floor}. HP ${run.hp} of ${run.maxHp}. Gold ${run.gold}. Screen: ${run.screen}. ${run.log[run.log.length - 1] || ''}`;
}
function save() { try { if (run && !run.over) localStorage.setItem('ashen-ledger-run', JSON.stringify(run)); else localStorage.removeItem('ashen-ledger-run'); } catch {} }
function loadSave() { try { return JSON.parse(localStorage.getItem('ashen-ledger-run')); } catch { return null; } }

// ---------- screens ----------
function renderTitle() {
  const saved = loadSave();
  const heroes = Object.entries(E.HEROES).map(([id, h]) => `
    <button class="hero ${heroPick === id ? 'sel' : ''}" data-hero="${id}">
      <div class="hi">${h.icon}</div><h3>${esc(h.name)}</h3>
      <p>❤ ${h.hp} HP · ${h.deck.length} starting cards</p><p>${esc(h.blurb)}</p></button>`).join('');
  app.innerHTML = `<div class="titlewrap">
    <h1 class="game">ASHEN LEDGER</h1>
    <p class="sub">The library-tower is burning, floor by floor, and the Author is rewriting the ending.
    Climb 3 acts of branching rooms, build a deck from 36 spells, hoard relics and potions,
    and reach the Final Folio before the last page turns to ash.</p>
    <div class="heroes">${heroes}</div>
    <div class="seedrow"><label>Seed <input id="seed" value="${esc(params.get('seed') || 'ember-' + Math.floor(Math.random() * 9999))}"></label>
    <button class="bigbtn" data-act="start">🔥 BEGIN THE CLIMB</button>
    ${saved ? `<button class="ghostbtn" data-act="continue">Continue saved run (Act ${saved.act}, ❤${saved.hp})</button>` : ''}</div>
    <p class="help">🖱 Click a card, then click an enemy to strike it (skills &amp; powers play instantly) · ⌨ 1–9 select card, Enter = End Turn, Esc = cancel ·
    Watch enemy <b>intents</b> above their heads: ⚔ attack, 🛡 block, ⬆ buff, 💀 debuff, ☠ poison. Vulnerable = +50% damage taken, Weak = −25% damage dealt.
    Elites and bosses drop relics. Rest to heal or upgrade. The merchant removes cards — a thin deck is a sharp deck.</p>
  </div>`;
}
const NODE_ICON = { fight: '⚔️', elite: '💀', event: '❓', rest: '🔥', shop: '🪙', boss: '👑' };
const NODE_NAME = { fight: 'Fight', elite: 'Elite', event: 'Event', rest: 'Rest', shop: 'Shop', boss: 'BOSS' };
function renderMap() {
  const nodes = run.map.nodes, W = 860, H = 700;
  const pos = (n) => ({ x: (n.col + 1) * (W / (n.cols + 1)), y: H - 40 - n.row * ((H - 96) / 8) });
  let edges = '', circles = '';
  for (const n of nodes) for (const nid of n.next) {
    const m = nodes.find(x => x.id === nid), a = pos(n), b = pos(m);
    const live = run.map.available.includes(nid) && (run.map.current === n.id || !run.map.current);
    edges += `<line class="edge ${live ? 'live' : ''}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  }
  for (const n of nodes) {
    const p = pos(n), avail = run.map.available.includes(n.id);
    const r = n.type === 'boss' ? 36 : 26;
    circles += `<g class="node ${avail ? 'avail' : ''} ${n.done ? 'done' : ''}" ${avail ? `data-node="${n.id}"` : ''}>
      <circle cx="${p.x}" cy="${p.y}" r="${r}"/>
      <text x="${p.x}" y="${p.y}">${NODE_ICON[n.type]}</text>
      <text class="nlabel" x="${p.x}" y="${p.y + r + 15}">${NODE_NAME[n.type]}</text></g>`;
  }
  app.innerHTML = `${topbar()}<div class="main"><div class="mapwrap">
    <h2>ACT ${run.act} — ${esc(E.actName(run.act).toUpperCase())}</h2>
    <div class="maphint">Choose your next room. Every path ends at the boss. 👑</div>
    <svg id="mapsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Branching map of rooms">${edges}${circles}</svg>
    <div class="legend"><span>⚔️ Fight</span><span>💀 Elite (relic!)</span><span>❓ Event</span><span>🔥 Rest / Upgrade</span><span>🪙 Shop</span><span>👑 Boss</span></div>
  </div></div>`;
}
function badgesFor(e) {
  let b = '';
  if (e.block) b += `<span class="badge blockb">🛡 ${e.block}</span>`;
  if (e.vuln) b += `<span class="badge vulnb">💔 Vuln ${e.vuln}</span>`;
  if (e.weak) b += `<span class="badge">🥀 Weak ${e.weak}</span>`;
  if (e.poison) b += `<span class="badge poisonb">☠ Poison ${e.poison}</span>`;
  if (e.str) b += `<span class="badge">💪 Str ${e.str}</span>`;
  return b || '<span class="badge" style="opacity:.35">—</span>';
}
function renderCombat() {
  const c = run.combat;
  const targeting = selectedCard !== null;
  const enemies = c.enemies.map((e, i) => {
    const intent = e.intent, buff = intent && intent.k !== 'atk';
    return `<div class="fighter enemy ${e.hp <= 0 ? 'dead' : ''} ${targeting && e.hp > 0 ? 'targetable' : ''}" data-enemy="${i}" id="enemy-${i}">
      ${e.hp > 0 ? `<div class="intent ${buff ? 'buff' : ''}" title="Enemy intent">${E.intentText(e)}</div>` : '<div class="intent buff">💀 slain</div>'}
      <div class="avatar">${e.icon}</div>
      <div class="fname">${e.boss ? '👑 ' : e.elite ? '💀 ' : ''}${esc(e.name)}</div>
      <div class="hpbar"><i style="width:${Math.max(0, e.hp / e.maxHp * 100)}%"></i><span>❤ ${Math.max(0, e.hp)} / ${e.maxHp}</span></div>
      <div class="badges">${badgesFor(e)}</div></div>`;
  }).join('');
  const pBadges = [
    c.block ? `<span class="badge blockb">🛡 Block ${c.block}</span>` : '',
    c.str ? `<span class="badge">💪 Str ${c.str}</span>` : '',
    c.dex ? `<span class="badge">🤸 Dex ${c.dex}</span>` : '',
    c.thorns ? `<span class="badge">🌵 Thorns ${c.thorns}</span>` : '',
    c.regen ? `<span class="badge poisonb">✚ Regen ${c.regen}</span>` : '',
    c.vuln ? `<span class="badge vulnb">💔 Vuln ${c.vuln}</span>` : '',
    c.weak ? `<span class="badge">🥀 Weak ${c.weak}</span>` : '',
  ].join('') || '<span class="badge" style="opacity:.35">no effects</span>';
  const mid = (c.hand.length - 1) / 2;
  const hand = c.hand.map((card, i) => {
    const d = E.cardDef(card);
    return cardHTML(card, { cant: d.cost > c.energy || d.unplayable, sel: selectedCard === i,
      rot: Math.round((i - mid) * 2.3), key: i + 1, attrs: `data-hand="${i}"` });
  }).join('');
  const potions = run.potions.map((p, i) => p
    ? `<button class="potion full" data-potion="${i}" title="${esc(E.POTIONS[p].name)}: ${esc(E.POTIONS[p].text)}">${E.POTIONS[p].icon}</button>`
    : `<button class="potion" disabled>·</button>`).join('');
  const incoming = E.incomingDamage(run);
  app.innerHTML = `${topbar()}<div class="main">
    <div class="arena"><div class="shelves"></div>
      <div class="fighter" id="player-fig">
        <div class="intent buff">Turn ${c.turn}${incoming ? ` · incoming ⚔ ${incoming}` : ''}</div>
        <div class="avatar">${E.HEROES[run.hero].icon}</div>
        <div class="fname">${esc(E.HEROES[run.hero].name)}</div>
        <div class="hpbar"><i style="width:${run.hp / run.maxHp * 100}%"></i><span>❤ ${run.hp} / ${run.maxHp}</span></div>
        <div class="badges">${pBadges}</div>
      </div>
      <div class="enemies">${enemies}</div>
    </div>
    <div class="hud">
      <div class="prompt">${targeting ? '🎯 Choose a target enemy (Esc to cancel)' : ''}</div>
      <div class="logline">${esc(run.log[run.log.length - 1] || '')}</div>
      <div class="hudrow">
        <div class="energy"><div><b>${c.energy}</b><small> / ${c.maxEnergy}</small><br><small>ENERGY</small></div></div>
        <div class="pile"><div class="pcard" data-act="deck" title="Draw pile">🂠</div>Draw ${c.draw.length}</div>
        <div class="hand">${hand || '<p style="color:var(--mut);align-self:center">No cards in hand — end your turn.</p>'}</div>
        <div class="pile discard"><div class="pcard" title="Discard pile">♻</div>Discard ${c.discard.length}${c.exhaust.length ? `<br>Exhaust ${c.exhaust.length}` : ''}</div>
        <div><div class="potions">${potions}</div>
        <button class="endturn" data-act="endturn" style="margin-top:8px">END TURN ⏭</button></div>
      </div>
    </div></div>`;
}

function renderReward() {
  const r = run.reward;
  const cards = r.cards.map((id, i) => `<div>${cardHTML({ id, up: false }, { attrs: `data-reward="${i}"` })}</div>`).join('');
  app.innerHTML = `${topbar()}<div class="main"><div class="panelwrap">
    <h2>${r.type === 'boss' ? '👑 BOSS SLAIN!' : r.type === 'elite' ? '💀 ELITE SLAIN!' : '⚔ VICTORY!'}</h2>
    <p class="story">+${r.gold} gold${r.potion ? ` · found a ${E.POTIONS[r.potion].icon} ${esc(E.POTIONS[r.potion].name)}` : ''}
    ${r.relic ? `<br>🏆 Relic claimed: <b style="color:var(--gold)">${E.RELICS[r.relic].icon} ${esc(E.RELICS[r.relic].name)}</b> — ${esc(E.RELICS[r.relic].text)}` : ''}</p>
    <p class="story">Choose a card for your deck (or skip — a thin deck is a sharp deck):</p>
    <div class="choices">${cards}</div>
    <button class="ghostbtn" data-act="skipreward">Skip card →</button>
  </div></div>`;
}
function renderShop() {
  const sh = run.shop;
  const cards = sh.cards.map((it, i) => `<div class="${it.sold ? 'sold' : ''}">
    ${cardHTML({ id: it.id, up: false }, { attrs: it.sold ? '' : `data-shopcard="${i}"` })}
    <div class="price">${it.sold ? 'SOLD' : '🪙 ' + it.price}</div></div>`).join('');
  app.innerHTML = `${topbar()}<div class="main"><div class="panelwrap">
    <h2>🪙 THE SINGED MERCHANT</h2>
    <p class="story">"Pages, potions, curiosities — everything must go before it burns. You have <b style="color:var(--gold)">${run.gold} gold</b>."</p>
    <div class="choices">${cards}</div>
    <div class="choices">
      ${sh.relic ? `<button class="choicebtn ${sh.relic.sold ? 'sold' : ''}" data-act="shoprelic">${E.RELICS[sh.relic.id].icon} <b>${esc(E.RELICS[sh.relic.id].name)}</b> — ${esc(E.RELICS[sh.relic.id].text)} <span class="price">${sh.relic.sold ? 'SOLD' : '🪙 ' + sh.relic.price}</span></button>` : ''}
      <button class="choicebtn ${sh.potion.sold ? 'sold' : ''}" data-act="shoppotion">${E.POTIONS[sh.potion.id].icon} <b>${esc(E.POTIONS[sh.potion.id].name)}</b> — ${esc(E.POTIONS[sh.potion.id].text)} <span class="price">${sh.potion.sold ? 'SOLD' : '🪙 ' + sh.potion.price}</span></button>
      <button class="choicebtn ${sh.removed ? 'sold' : ''}" data-act="shopremove">🔥 <b>Card removal</b> — the merchant burns one card from your deck <span class="price">${sh.removed ? 'USED' : '🪙 ' + sh.removePrice}</span></button>
    </div>
    <button class="bigbtn" data-act="leaveshop">LEAVE SHOP →</button>
  </div></div>`;
}
function renderRest() {
  app.innerHTML = `${topbar()}<div class="main"><div class="panelwrap">
    <h2>🔥 A QUIET ALCOVE</h2>
    <p class="story">For once, nothing here is on fire. You are at ${run.hp}/${run.maxHp} HP.
    Rest and recover, or spend the calm sharpening a page of your deck.</p>
    <button class="choicebtn" data-act="restheal">😴 <b>Rest</b> — heal ${Math.round(run.maxHp * 0.3)} HP (30% of max)</button>
    <button class="choicebtn" data-act="restupgrade">⚒ <b>Upgrade</b> — choose a card to improve permanently (+)</button>
  </div></div>`;
}
function renderEvent() {
  const ev = run.event;
  app.innerHTML = `${topbar()}<div class="main"><div class="panelwrap">
    <div style="font-size:76px">${ev.icon}</div><h2>${esc(ev.title.toUpperCase())}</h2>
    <p class="story">${esc(ev.text)}</p>
    ${ev.choices.map((c, i) => `<button class="choicebtn" data-event="${i}">${esc(c.label)}</button>`).join('')}
  </div></div>`;
}
function renderEnd() {
  const win = run.over === 'win', st = run.stats;
  app.innerHTML = `${topbar()}<div class="main"><div class="panelwrap">
    <div style="font-size:88px">${win ? '🏆' : '💀'}</div>
    <h2>${win ? 'THE LEDGER IS YOURS' : 'THE TOWER KEEPS YOUR STORY'}</h2>
    <p class="story">${win
      ? 'The Author sets down the pen. Dawn comes up over a library that will not burn today, and every page of it knows your name.'
      : `You fell in Act ${run.act} (${esc(E.actName(run.act))}), floor ${run.floor}. The shelves close over another unfinished story… but the seed remembers.`}</p>
    <div class="stats">
      <div class="stat">⭐ Score <b>${E.score(run)}</b></div>
      <div class="stat">💀 Kills <b>${st.kills}</b></div>
      <div class="stat">👑 Elites <b>${st.elites}</b></div>
      <div class="stat">🃏 Cards played <b>${st.cardsPlayed}</b></div>
      <div class="stat">⚔ Damage dealt <b>${st.dmgDealt}</b></div>
      <div class="stat">🪙 Gold earned <b>${st.goldEarned}</b></div>
      <div class="stat">📚 Final deck <b>${run.deck.length}</b></div>
      <div class="stat">🏺 Relics <b>${run.relics.length}</b></div>
    </div>
    <p class="story">Seed: <b>${esc(run.seed)}</b> · Hero: ${esc(E.HEROES[run.hero].name)}</p>
    <button class="bigbtn" data-act="again">🔥 NEW RUN</button>
  </div></div>`;
}
function renderDeckModal(pickMode) {
  const cards = run.deck.map((c, i) => cardHTML(c, { attrs: pickMode ? `data-deckpick="${i}"` : '' })).join('');
  return `<div class="modal"><h2>🂠 YOUR DECK (${run.deck.length} cards)${pickMode === 'upgrade' ? ' — pick one to upgrade' : pickMode === 'remove' ? ' — pick one to burn' : ''}</h2>
    <div class="deckgrid">${cards}</div>
    <button class="ghostbtn" data-act="closedeck" style="margin-top:20px">Close ✕</button></div>`;
}
let deckPickMode = null;
function render() {
  if (screen === 'title' || !run) renderTitle();
  else if (run.screen === 'map') renderMap();
  else if (run.screen === 'combat') renderCombat();
  else if (run.screen === 'reward') renderReward();
  else if (run.screen === 'shop') renderShop();
  else if (run.screen === 'rest') renderRest();
  else if (run.screen === 'event') renderEvent();
  else renderEnd();
  if (showDeck && run) app.insertAdjacentHTML('beforeend', renderDeckModal(deckPickMode));
  announce(); save();
  playFx();
}
// floating combat numbers from engine fx queue
function playFx() {
  if (!run?.combat) { lastFxSeen = 0; return; }
  const fx = run.combat.fx;
  for (let i = lastFxSeen; i < fx.length; i++) {
    const f = fx[i];
    const el = document.getElementById(f.target === -1 ? 'player-fig' : `enemy-${f.target}`);
    if (!el || !f.amount) continue;
    const r = el.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'floater ' + (f.kind === 'dmg' ? (f.target === -1 ? 'hurt' : '') : f.kind);
    d.textContent = f.kind === 'dmg' ? `-${f.amount}` : f.kind === 'block' ? `🛡+${f.amount}` : f.kind === 'heal' ? `+${f.amount}` : `☠${f.amount}`;
    d.style.left = (r.left + r.width / 2 + (Math.random() * 50 - 25)) + 'px';
    d.style.top = (r.top + r.height * 0.32) + 'px';
    fxLayer.appendChild(d);
    setTimeout(() => d.remove(), 1100);
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }
  lastFxSeen = fx.length;
}

// ---------- actions ----------
function afterAction(sound) {
  if (sound) sfx[sound]?.();
  if (run?.over === 'win') sfx.win();
  if (run?.over === 'lose') sfx.lose();
  if (run?.screen === 'reward') sfx.gold();
  selectedCard = null;
  render();
}
function tryPlayCard(handIdx, targetIdx) {
  const card = run.combat.hand[handIdx];
  if (!card) return;
  const d = E.cardDef(card);
  const needsTarget = (d.dmg || d.vuln || d.weak || d.poison || d.poisonMult) && d.target !== 'all';
  const alive = run.combat.enemies.filter(e => e.hp > 0).length;
  if (needsTarget && targetIdx === undefined && alive > 1) {
    selectedCard = selectedCard === handIdx ? null : handIdx;
    sfx.click(); render(); return;
  }
  if (E.playCard(run, handIdx, targetIdx ?? 0)) afterAction(d.dmg ? 'hit' : d.block ? 'block' : 'card');
  else { beep(140, .12, 'square', .05); }
}
app.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act],[data-hero],[data-node],[data-hand],[data-enemy],[data-reward],[data-shopcard],[data-event],[data-potion],[data-deckpick]');
  if (!t) return;
  const ds = t.dataset;
  if (ds.hero) { heroPick = ds.hero; sfx.click(); render(); return; }
  if (ds.node) { if (E.chooseNode(run, ds.node)) afterAction('click'); return; }
  if (ds.hand !== undefined) { tryPlayCard(+ds.hand); return; }
  if (ds.enemy !== undefined) {
    if (selectedCard !== null) tryPlayCard(selectedCard, +ds.enemy);
    return;
  }
  if (ds.reward !== undefined) { E.chooseReward(run, +ds.reward); afterAction('card'); return; }
  if (ds.shopcard !== undefined) { if (E.shopBuyCard(run, +ds.shopcard)) afterAction('gold'); else beep(140, .12, 'square', .05); return; }
  if (ds.event !== undefined) {
    const msg = E.eventChoice(run, +ds.event);
    if (msg) run.log.push(msg);
    afterAction('click'); return;
  }
  if (ds.potion !== undefined) {
    const first = run.combat.enemies.findIndex(e => e.hp > 0);
    if (E.usePotion(run, +ds.potion, first)) afterAction('hit');
    return;
  }
  if (ds.deckpick !== undefined) {
    const i = +ds.deckpick;
    if (deckPickMode === 'upgrade' && !run.deck[i].up) { showDeck = false; deckPickMode = null; E.restUpgrade(run, i); afterAction('gold'); }
    else if (deckPickMode === 'remove') { if (E.shopRemoveCard(run, i)) { showDeck = false; deckPickMode = null; afterAction('hit'); } }
    return;
  }
  switch (ds.act) {
    case 'start': {
      const seed = document.getElementById('seed')?.value.trim() || 'ashen';
      run = E.createRun(seed, heroPick); screen = 'game'; lastFxSeen = 0; afterAction('win'); break;
    }
    case 'continue': { const s = loadSave(); if (s) { run = s; screen = 'game'; render(); } break; }
    case 'again': case 'quit': screen = 'title'; run = null; render(); break;
    case 'mute': muted = !muted; render(); break;
    case 'deck': showDeck = true; deckPickMode = null; render(); break;
    case 'closedeck': showDeck = false; deckPickMode = null; render(); break;
    case 'endturn': E.endTurn(run); afterAction(run.over ? undefined : 'hurt'); break;
    case 'skipreward': E.chooseReward(run, null); afterAction('click'); break;
    case 'shoprelic': if (E.shopBuyRelic(run)) afterAction('gold'); break;
    case 'shoppotion': if (E.shopBuyPotion(run)) afterAction('gold'); break;
    case 'shopremove': if (!run.shop.removed && run.gold >= run.shop.removePrice) { showDeck = true; deckPickMode = 'remove'; render(); } break;
    case 'leaveshop': E.leaveShop(run); afterAction('click'); break;
    case 'restheal': E.restHeal(run); afterAction('card'); break;
    case 'restupgrade': showDeck = true; deckPickMode = 'upgrade'; render(); break;
  }
});
addEventListener('keydown', (ev) => {
  if (screen !== 'game' || !run) {
    if (ev.key === 'Enter' && screen === 'title') document.querySelector('[data-act="start"]')?.click();
    return;
  }
  if (ev.key === 'Escape') { selectedCard = null; showDeck = false; deckPickMode = null; render(); return; }
  if (run.screen === 'combat') {
    if (ev.key >= '1' && ev.key <= '9') { const i = +ev.key - 1; if (run.combat.hand[i]) tryPlayCard(i); }
    else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); E.endTurn(run); afterAction('hurt'); }
  } else if (run.screen === 'map' && ev.key >= '1' && ev.key <= '9') {
    const id = run.map.available[+ev.key - 1];
    if (id && E.chooseNode(run, id)) afterAction('click');
  }
});

// ---------- screenshot staging (?shot=combat|map|reward|shop|title) ----------
// Builds a rich, honest mid-run state through the real engine so screenshots
// show actual gameplay: upgraded cards, relics, statuses, intents.
function stageShot(kind) {
  run = E.createRun(params.get('seed') || 'ember-7', 'archivist');
  screen = 'game';
  run.act = 2; run.floor = 5; run.hp = 58; run.maxHp = 87; run.gold = 214;
  run.relics = ['brasskey', 'quill', 'whetstone', 'bloodink', 'lantern'];
  run.potions = ['fire', 'heal', 'energy'];
  run.deck.push({ id: 'wildfire', up: true }, { id: 'flurry', up: false }, { id: 'annotate', up: true },
    { id: 'venomcloud', up: false }, { id: 'grandfinale', up: false }, { id: 'bulwark', up: true });
  run.deck[0].up = true; run.deck[5].up = true;
  if (kind === 'map') { run.map.current = run.map.nodes.find(n => n.row === 4).id; const cur = run.map.nodes.find(n => n.id === run.map.current); cur.done = true; run.map.available = cur.next; render(); return; }
  if (kind === 'shop') { run.map.available = [run.map.nodes.find(n => n.type === 'shop')?.id || run.map.nodes[3].id]; const n = run.map.nodes.find(x => x.id === run.map.available[0]); n.type = 'shop'; E.chooseNode(run, n.id); render(); return; }
  // combat vs an elite + friend, mid-turn with statuses up
  run.map.available = [run.map.nodes[0].id];
  E.chooseNode(run, run.map.nodes[0].id);
  const c = run.combat;
  c.enemies = [
    { id: 'phoenix', name: 'Gallery Phoenix', icon: '🦅', hp: 54, maxHp: 79, block: 0, vuln: 2, weak: 0, poison: 6, str: 2, intentIdx: 2, intent: { k: 'atk', d: 16 }, elite: true },
    { id: 'cultist', name: 'Pyre Cultist', icon: '🕯', hp: 31, maxHp: 38, block: 6, vuln: 0, weak: 1, poison: 0, str: 3, intentIdx: 1, intent: { k: 'atk', d: 6, h: 2 } },
  ];
  c.hand = [{ id: 'wildfire', up: true }, { id: 'strike', up: true }, { id: 'guard', up: true }, { id: 'grandfinale', up: false }, { id: 'venomcloud', up: false }];
  c.energy = 3; c.block = 8; c.str = 2; c.turn = 4; run.floor = 5;
  run.log.push('The Gallery Phoenix screeches — 16 damage incoming. Your move, Archivist.');
  if (kind === 'reward') {
    c.enemies.forEach(e => e.hp = 0);
    E.playCard(run, 1, 0); // triggers winCombat through the real path... hand may differ; fallback below
    if (run.screen !== 'reward') { run.reward = { gold: 47, cards: ['apocalypse', 'phoenix', 'crescendo'], potion: 'str', relic: 'hourglass', type: 'elite' }; run.combat = null; run.screen = 'reward'; }
    else { run.reward.cards = ['apocalypse', 'phoenix', 'crescendo']; run.reward.relic = 'hourglass'; run.reward.type = 'elite'; }
  }
  render();
}
if (params.get('shot')) stageShot(params.get('shot'));
else render();
