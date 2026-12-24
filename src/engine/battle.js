
let battleRng = Math.random;
function setBattleSeed(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  battleRng = function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_SLOTS = 10;
const COOL_FLOOR = 1.0;
const ICD_SEC = 0.25;

const battle = {
  running: false, paused: false, time: 0, riftActive: false,
  playerHp: 1200, enemyHp: 1200, playerMaxHp: 1200, enemyMaxHp: 1200,
  playerWeather: "none", playerWeatherLeft: 0,
  playerPassives: [], enemyPassives: [],
  playerBoard: [], enemyBoard: [], pcBox: [],
  selected: null, logs: [], stats: {}, lastEventAt: {}, leftoversTimer: 0
};

const TIER_BASE_MULT = {
  bronze: 1.0,
  silver: 1.45,
  gold: 2.12,
  diamond: 3.0,
  legendary: 3.35
};

function computeCdForCardTier(base, tier) {
  const tableCd = (typeof TIER_CD_TABLE !== "undefined" && TIER_CD_TABLE[tier]) || base.cd || 3.6;
  const offset = (typeof CARD_CD_OFFSET !== "undefined" && CARD_CD_OFFSET[base.id]) || 0;
  const sizeAdj = base.size === 3 ? 0.65 : base.size === 1 ? -0.35 : 0;
  const blended = (tableCd * 0.65 + (base.cd || 3.6) * 0.35) + offset + sizeAdj;
  return Math.max(COOL_FLOOR, Number(blended.toFixed(2)));
}

function tierMultiplierFor(base, tier) {
  const targetMult = TIER_BASE_MULT[tier] || 1.0;
  const startMult = TIER_BASE_MULT[base.startTier] || 1.0;
  return Math.max(0.75, targetMult / startMult);
}

function applyTierCondUpgrade(u, newTier) {
  const map = (typeof TIER_COND_UPGRADE !== "undefined" && TIER_COND_UPGRADE[u.cardId]) || null;
  const entry = map && map[newTier];
  if (entry) {
    if (entry.cond) u.cond = entry.cond;
    if (typeof entry.charge === "number") u.chargeBonus = entry.charge;
    if (typeof entry.shieldBonus === "number") u.condShieldBonus = entry.shieldBonus;
  }
}

function setUnitTier(u, newTier) {
  const base = CARDS.find(c => c.id === u.cardId) || CARDS[0];
  if (!TIERS.includes(newTier)) return false;
  const stg = resolveStage(base, newTier);
  const oldMult = tierMultiplierFor(base, u.tier);
  const newMult = tierMultiplierFor(base, newTier);
  const ratio = newMult / Math.max(0.01, oldMult);
  const dotRatio = Math.pow(ratio, 0.85);
  u.tier = newTier;
  u.name = stg.name;
  u.dmg = Math.max(0, Math.round(u.dmg * ratio));
  u.shield = Math.max(0, Math.round(u.shield * ratio));
  u.heal = Math.max(0, Math.round(u.heal * ratio));
  u.burn = Math.max(0, Math.round(u.burn * dotRatio));
  u.poison = Math.max(0, Math.round(u.poison * dotRatio));
  u.cd = computeCdForCardTier(base, newTier);
  u.multicast = base.multicast || 0;
  if (base.crit && (newTier === "gold" || newTier === "diamond")) {
    u.crit = Math.min(0.65, Number((base.crit + (newTier === "diamond" ? 0.12 : 0.06)).toFixed(2)));
  }
  applyTierCondUpgrade(u, newTier);
  if (battle.stats[u.uid]) battle.stats[u.uid].name = u.name;
  return true;
}

function makeUnit(cardId, side, tierOverride, tera = "none", origin = "shop") {
  const base = CARDS.find(c => c.id === cardId) || CARDS[0];
  const tier = tierOverride || base.startTier || "bronze";
  const stg = resolveStage(base, tier);
  const scale = tierMultiplierFor(base, tier);
  const uid = `${side}_${base.id}_${battleRng().toString(36).slice(2, 7)}`;
  battle.stats[uid] = { name: stg.name, side, dmg: 0, heal: 0, shield: 0, casts: 0, crits: 0 };
  const unitObj = {
    uid, side, cardId: base.id, itemSlug: base.itemSlug || null, name: stg.name, type: base.type, size: base.size,
    cd: computeCdForCardTier(base, tier),
    dmg: Math.round((base.dmg || 0) * scale), shield: Math.round((base.shield || 0) * scale),
    heal: Math.round((base.heal || 0) * scale), burn: Math.round((base.burn || 0) * scale),
    poison: Math.round((base.poison || 0) * scale), freeze: base.freeze || 0, crit: base.crit || 0,
    adjHaste: base.adjHaste || 0, multicast: base.multicast || 0, immuneCC: !!base.immuneCC, cleanse: !!base.cleanse,
    rankType: base.rankType || "none", rankDmg: base.rankDmg || 0, rankShield: base.rankShield || 0, rankHeal: base.rankHeal || 0,
    cond: base.cond || "", tier, tera, origin, progress: 0, ammo: base.ammo ?? null,
    rankBonusDmg: 0, rankBonusShield: 0, rankBonusHeal: 0, chargeBonus: 0, condShieldBonus: 25,
    hasteTimer: 0, freezeTimer: 0, paralyzeTimer: 0, burnStacks: 0, poisonStacks: 0, lunge: false, critFlash: false
  };
  applyTierCondUpgrade(unitObj, tier);
  return unitObj;
}

function canUpgradeWithCap(u, maxTier) {
  const base = CARDS.find(c => c.id === u.cardId);
  if (!base || u.tier === "legendary" || u.tier === "diamond") return false;
  const uIdx = TIERS.indexOf(u.tier);
  const capIdx = TIERS.indexOf(maxTier);
  if (uIdx < 0 || capIdx < 0 || uIdx > capIdx) return false;
  const nextTier = TIERS[uIdx + 1];
  return !!base.stages[nextTier];
}

function evolveUnit(u, forcedNextTier = null) {
  const base = CARDS.find(c => c.id === u.cardId);
  const idx = TIERS.indexOf(u.tier);
  if (!base || idx < 0 || idx >= TIERS.length - 1 || u.tier === "legendary") return false;
  const nextTier = forcedNextTier || TIERS[idx + 1];
  if (!base.stages[nextTier]) return false;
  return setUnitTier(u, nextTier);
}

function boardUsed(board) { return board.reduce((s, u) => s + u.size, 0); }

function pushLog(msg, cat = "system", cls = "") {
  battle.logs.unshift({ time: battle.time.toFixed(1), msg, cat, cls });
  if (battle.logs.length > 140) battle.logs.pop();
  if (typeof renderLog === "function") renderLog();
}

function hasPassive(side, id) { return (side === "player" ? battle.playerPassives : battle.enemyPassives).includes(id); }

function applyHeal(side, amount, sourceUid, isCond = false) {
  if (amount <= 0) return;
  const val = Math.round(amount);
  if (side === "player") battle.playerHp = Math.min(battle.playerMaxHp, battle.playerHp + val);
  else battle.enemyHp = Math.min(battle.enemyMaxHp, battle.enemyHp + val);
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].heal += val;
  if (!isCond) emitEvent("heal", side, sourceUid);
}

function applyHpDamage(targetSide, amount, sourceUid, label) {
  if (amount <= 0 || battle.playerHp <= 0 || battle.enemyHp <= 0) return;
  const dmg = Math.round(amount);
  if (targetSide === "player") battle.playerHp = Math.max(0, battle.playerHp - dmg);
  else battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].dmg += dmg;
  pushLog(`${label} → ${dmg} 실제 피해`, "damage", "log-crit");
  if (typeof spawnFloatingText === "function") spawnFloatingText(`-${dmg}`, targetSide === "player", dmg >= 140 ? "#ff5c77" : "#fbbf24");
  if (dmg >= 150 && typeof triggerScreenShake === "function") triggerScreenShake(180);
  emitEvent("hp_damage", targetSide, null);
}

function chargeUnit(u, sec, sourceLabel) {
  if (u.freezeTimer > 0) return;
  u.progress = Math.min(u.cd, u.progress + sec);
  if (sourceLabel) pushLog(`[조건부] ${sourceLabel} → ${u.name} 충전 +${sec.toFixed(1)}s`, "cond", "log-cond");
}

function emitEvent(ev, side, actorUid) {
  const key = `${side}_${ev}_${actorUid || "any"}`;
  const now = battle.time;
  if (battle.lastEventAt[key] && now - battle.lastEventAt[key] < ICD_SEC) return;
  battle.lastEventAt[key] = now;

  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const enemies = side === "player" ? battle.enemyBoard : battle.playerBoard;

  allies.forEach((u, idx) => {
    if (ev === "ally_cast" && actorUid && actorUid !== u.uid) {
      const actorIdx = allies.findIndex(x => x.uid === actorUid);
      if (Math.abs(actorIdx - idx) === 1 && u.cardId === "pikachu") chargeUnit(u, u.chargeBonus || 0.5, "피카츄 인접 발동");
      if (u.rankType === "react_haste" && u.hasteTimer > 0) u.rankBonusDmg += u.rankDmg;
    }
    if (ev === "burn_applied" && u.cardId === "charmander") chargeUnit(u, u.chargeBonus || 0.3, `${u.name} 화상 반응`);
    if (ev === "shield_gained" && u.cardId === "onix") chargeUnit(u, u.chargeBonus || 0.6, `${u.name} 방어막 반응`);
    if (ev === "heal" && u.cardId === "chansey") { const sb = u.condShieldBonus || 25; u.rankBonusShield += sb; pushLog(`[조건부] ${u.name} 회복 연동 → 방어막 +${sb}`, "cond", "log-cond"); }
    if (ev === "hp_damage" && u.cardId === "machamp") { chargeUnit(u, u.chargeBonus || 0.4, `${u.name} 근성`); u.rankBonusDmg += u.rankDmg; }
  });

  if (ev === "freeze_applied") {
    enemies.forEach(u => { if (u.cardId === "lapras") chargeUnit(u, u.chargeBonus || 0.8, `${u.name} 빙결 반응`); });
  }
}

function castOnce(u, allies, enemies, isPlayer, hitIdx) {
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";
  const st = battle.stats[u.uid];

  const bandMult = hasPassive(side, "choice_band") ? 1.25 : 1;
  const evioMult = hasPassive(side, "eviolite") ? 1.35 : 1;
  const sunBoost = (side === "player" && battle.playerWeather === "sun") ? 1.25 : 1;

  const isCrit = battleRng() < (u.crit + (u.tera === "fighting" ? 0.5 : 0));
  const critMult = isCrit ? 2 : 1;

  if (st) { st.casts += 1; if (isCrit) st.crits += 1; }
  u.lunge = true; u.critFlash = isCrit;
  setTimeout(() => { u.lunge = false; u.critFlash = false; }, 220);

  if (u.dmg > 0) applyHpDamage(enemySide, (u.dmg + u.rankBonusDmg) * bandMult * sunBoost * critMult, u.uid, `${u.name}${isCrit ? " 급소2x" : ""}(${hitIdx + 1}타)`);
  if (u.shield > 0) {
    const sh = Math.round((u.shield + u.rankBonusShield) * evioMult * (u.tera === "steel" ? 1.4 : 1) * critMult);
    if (st) st.shield += sh;
    pushLog(`${u.name} 방어막 +${sh}`, "defense", "log-def");
    emitEvent("shield_gained", side, u.uid);
  }
  if (u.heal > 0) {
    const h = Math.round((u.heal + u.rankBonusHeal) * critMult);
    applyHeal(side, h, u.uid, false);
    pushLog(`${u.name} 회복 +${h}`, "defense", "log-def");
  }
  if (u.burn > 0 && enemies.length) {
    const b = Math.round(u.burn * sunBoost * (u.tera === "fire" ? 1.2 : 1) * critMult);
    const t = enemies[Math.floor(battleRng() * enemies.length)];
    t.burnStacks += b;
    pushLog(`${u.name} → ${t.name} 화상 +${b}`, "status");
    emitEvent("burn_applied", side, u.uid);
  }
  if (u.poison > 0 && enemies.length) {
    const p = Math.round(u.poison * (u.tera === "poison" ? 1.15 : 1) * critMult);
    const t = enemies[Math.floor(battleRng() * enemies.length)];
    t.poisonStacks += p;
    pushLog(`${u.name} → ${t.name} 맹독 +${p}`, "status");
  }
  if (u.freeze > 0 && enemies.length) {
    const pool = enemies.filter(e => !e.immuneCC && e.tera !== "ghost");
    if (pool.length) {
      const t = pool[Math.floor(battleRng() * pool.length)];
      t.freezeTimer = Math.max(t.freezeTimer, u.freeze);
      pushLog(`${u.name} → ${t.name} 빙결 ${u.freeze}s`, "status");
      emitEvent("freeze_applied", side, u.uid);
    }
  }
  if (u.adjHaste > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i]) allies[i].hasteTimer = Math.max(allies[i].hasteTimer, u.adjHaste); });
  }
  if (u.rankType === "self") { u.rankBonusDmg += u.rankDmg; u.rankBonusShield += u.rankShield; }
  else if (u.rankType === "adj") { const idx = allies.indexOf(u); [idx - 1, idx + 1].forEach(i => { if (allies[i]) allies[i].rankBonusDmg += u.rankDmg; }); }
  else if (u.rankType === "team") { allies.forEach(a => { a.rankBonusHeal += u.rankHeal; a.poisonStacks = Math.max(0, a.poisonStacks - 4); }); }

  emitEvent("ally_cast", side, u.uid);
}

function triggerUnit(u, allies, enemies, isPlayer) {
  if (u.ammo !== null) { if (u.ammo <= 0) return; u.ammo -= 1; }
  const extra = (u.multicast || 0) + (u.cardId === "pikachu" && battle.playerWeather === "rain" ? 1 : 0);
  const totalHits = 1 + extra;
  for (let h = 0; h < totalHits; h++) {
    setTimeout(() => {
      if (!battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0) return;
      castOnce(u, allies, enemies, isPlayer, h);
    }, h * ICD_SEC * 1000);
  }
}

function stepBattle(dt) {
  if (!battle.running || battle.paused) return;
  const speed = Number(document.getElementById("speedSelect").value || 1);
  const delta = dt * speed;
  battle.time += delta;

  if (battle.playerWeatherLeft > 0) {
    battle.playerWeatherLeft = Math.max(0, battle.playerWeatherLeft - delta);
    if (battle.playerWeatherLeft === 0) battle.playerWeather = "none";
  }
  if (hasPassive("player", "leftovers")) {
    battle.leftoversTimer += delta;
    if (battle.leftoversTimer >= 4.0) {
      battle.leftoversTimer -= 4.0;
      applyHeal("player", 65, null, false);
      pushLog("먹다남은음식 → 아군 HP +65 회복", "defense", "log-def");
    }
  }
  if (battle.time >= 25) {
    battle.riftActive = true;
    const riftDmg = 55 * delta;
    battle.playerHp = Math.max(0, battle.playerHp - riftDmg);
    battle.enemyHp = Math.max(0, battle.enemyHp - riftDmg);
  }

  const tickSide = (board, enemies, isPlayer) => {
    const side = isPlayer ? "player" : "enemy";
    board.forEach(u => {
      if (u.burnStacks > 0) { applyHpDamage(side, Math.min(u.burnStacks, 18) * delta, null, `${u.name} 화상`); u.burnStacks = Math.max(0, u.burnStacks - 4 * delta); }
      if (u.poisonStacks > 0) applyHpDamage(side, Math.min(u.poisonStacks, 20) * delta, null, `${u.name} 맹독`);
      if (u.freezeTimer > 0) { u.freezeTimer = Math.max(0, u.freezeTimer - delta); return; }
      let rate = 1;
      if (u.paralyzeTimer > 0) { u.paralyzeTimer = Math.max(0, u.paralyzeTimer - delta); rate *= 0.5; }
      if (u.hasteTimer > 0) { u.hasteTimer = Math.max(0, u.hasteTimer - delta); rate *= 2; }
      u.progress += delta * rate;
      if (u.progress >= u.cd) { u.progress -= u.cd; triggerUnit(u, board, enemies, isPlayer); }
    });
  };

  tickSide(battle.playerBoard, battle.enemyBoard, true);
  if (battle.playerHp > 0 && battle.enemyHp > 0) tickSide(battle.enemyBoard, battle.playerBoard, false);

  if (battle.playerHp <= 0 || battle.enemyHp <= 0) {
    battle.running = false;
    const res = battle.enemyHp <= 0 && battle.playerHp <= 0 ? "무승부" : battle.enemyHp <= 0 ? "승리!" : "패배";
    pushLog(`전투 종료 — ${res}`, "system", "log-sys");
  }
}
