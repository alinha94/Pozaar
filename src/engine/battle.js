
function notifyUnitDelta(u, text, color = "#fde047") {
  if (!u || !text) return;
  u.lastDelta = { text, color, until: battle.time + 1.15 };
  if (typeof spawnUnitFloatingDelta === "function") {
    spawnUnitFloatingDelta(u.uid, text, color);
  }
}


function unitCanDealDamage(u) {
  return !!u && (u.dmg > 0 || u.rankBonusDmg > 0 || u.rankDmg > 0 || u.shieldBashRatio > 0 || u.explodeDmg > 0);
}
function unitCanGainShield(u) {
  return !!u && (u.shield > 0 || u.rankBonusShield > 0 || u.rankShield > 0 || u.cardId === "chansey");
}
function unitCanHeal(u) {
  return !!u && (u.heal > 0 || u.rankBonusHeal > 0 || u.rankHeal > 0);
}
function unitCanCrit(u) {
  return !!u && (u.crit > 0 || u.tera === "fighting");
}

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
  playerShield: 0, enemyShield: 0,
  playerWeather: "none", playerWeatherLeft: 0,
  enemyWeather: "none", enemyWeatherLeft: 0,
  playerPassives: [], enemyPassives: [],
  playerBoard: [], enemyBoard: [], pcBox: [],
  chaosCount: { player: 0, enemy: 0 },
  reviveOrbUsed: { player: false, enemy: false },
  selected: null, logs: [], stats: {}, lastEventAt: {}, leftoversTimer: 0
};

const TIER_OUTPUT_MULT = {
  bronze: 1.0,
  silver: 1.48,
  gold: 2.18,
  diamond: 3.15,
  legendary: 3.45
};

const TIER_COOLDOWN_MODE_MULT = {
  bronze: 1.0,
  silver: 1.18,
  gold: 1.38,
  diamond: 1.62,
  legendary: 1.75
};

function computeCdForCardTier(base, tier) {
  if (base.scaleMode === "cooldown" && base.cdByTier) {
    const order = ["bronze", "silver", "gold", "diamond", "legendary"];
    const idx = order.indexOf(tier);
    for (let i = idx; i >= 0; i--) {
      if (typeof base.cdByTier[order[i]] === "number") {
        return Math.max(COOL_FLOOR, base.cdByTier[order[i]]);
      }
    }
  }
  return Math.max(COOL_FLOOR, base.cd || 4.0);
}

function tierMultiplierFor(base, tier) {
  const table = base.scaleMode === "cooldown" ? TIER_COOLDOWN_MODE_MULT : TIER_OUTPUT_MULT;
  const targetMult = table[tier] || 1.0;
  const startMult = table[base.startTier] || 1.0;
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
  if (u.explodeDmg) u.explodeDmg = Math.round(u.explodeDmg * ratio);
  if (u.explodeBurn) u.explodeBurn = Math.round(u.explodeBurn * dotRatio);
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
    uid, side, cardId: base.id, gen: base.gen || 1, itemSlug: base.itemSlug || null,
    name: stg.name, type: base.type, size: base.size, scaleMode: base.scaleMode || "output",
    gimmickTag: base.gimmickTag || "", adjMode: base.adjMode || "",
    cd: computeCdForCardTier(base, tier),
    dmg: Math.round((base.dmg || 0) * scale), shield: Math.round((base.shield || 0) * scale),
    heal: Math.round((base.heal || 0) * scale), burn: Math.round((base.burn || 0) * scale),
    poison: Math.round((base.poison || 0) * scale), freeze: base.freeze || 0, crit: base.crit || 0,
    adjHaste: base.adjHaste || 0, adjCharge: base.adjCharge || 0, multicast: base.multicast || 0,
    immuneCC: !!base.immuneCC, cleanse: !!base.cleanse,
    selfDmg: base.selfDmg || 0, selfBurn: base.selfBurn || 0,
    selfDestructAfter: base.selfDestructAfter || 0,
    explodeDmg: Math.round((base.explodeDmg || 0) * scale),
    explodeBurn: Math.round((base.explodeBurn || 0) * scale),
    shieldBashRatio: base.shieldBashRatio || 0,
    setWeather: base.setWeather || "",
    reloadAmmo: base.reloadAmmo || 0,
    reviveAlly: base.reviveAlly || 0,
    rankType: base.rankType || "none", rankDmg: base.rankDmg || 0, rankShield: base.rankShield || 0, rankHeal: base.rankHeal || 0,
    cond: base.cond || "", tier, tera, origin, progress: 0,
    maxAmmo: base.ammo ?? null, ammo: base.ammo ?? null,
    castsThisBattle: 0, destroyed: false,
    rankBonusDmg: 0, rankBonusShield: 0, rankBonusHeal: 0, chargeBonus: 0, condShieldBonus: 35,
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
  if (battle.logs.length > 160) battle.logs.pop();
  if (typeof renderLog === "function") renderLog();
}

function hasPassive(side, id) { return (side === "player" ? battle.playerPassives : battle.enemyPassives).includes(id); }

function addShield(side, amount, sourceUid) {
  if (amount <= 0) return;
  const val = Math.round(amount);
  if (side === "player") battle.playerShield += val;
  else battle.enemyShield += val;
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].shield += val;
}

function applyHeal(side, amount, sourceUid, isCond = false) {
  if (amount <= 0) return;
  const val = Math.round(amount);
  if (side === "player") battle.playerHp = Math.min(battle.playerMaxHp, battle.playerHp + val);
  else battle.enemyHp = Math.min(battle.enemyMaxHp, battle.enemyHp + val);
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].heal += val;
  if (!isCond) emitEvent("heal", side, sourceUid);
}

function applyHpDamage(targetSide, amount, sourceUid, label, bypassShield = false) {
  if (amount <= 0 || battle.playerHp <= 0 || battle.enemyHp <= 0) return;
  let dmg = Math.round(amount);
  let absorbed = 0;
  if (!bypassShield) {
    if (targetSide === "player" && battle.playerShield > 0) {
      absorbed = Math.min(battle.playerShield, dmg);
      battle.playerShield -= absorbed;
      dmg -= absorbed;
    } else if (targetSide === "enemy" && battle.enemyShield > 0) {
      absorbed = Math.min(battle.enemyShield, dmg);
      battle.enemyShield -= absorbed;
      dmg -= absorbed;
    }
  }
  if (dmg > 0) {
    if (targetSide === "player") battle.playerHp = Math.max(0, battle.playerHp - dmg);
    else battle.enemyHp = Math.max(0, battle.enemyHp - dmg);
  }
  const totalDealt = absorbed + dmg;
  if (sourceUid && battle.stats[sourceUid]) battle.stats[sourceUid].dmg += totalDealt;
  if (absorbed > 0 && dmg > 0) pushLog(`${label} → 방어막 ${absorbed} 흡수 + ${dmg} HP 피해`, "damage", "log-crit");
  else if (absorbed > 0) pushLog(`${label} → 방어막 ${absorbed} 완전 방어!`, "defense", "log-def");
  else pushLog(`${label} → ${dmg} 실제 피해`, "damage", "log-crit");

  if (typeof spawnFloatingText === "function" && totalDealt >= 8) {
    spawnFloatingText(absorbed > 0 && dmg === 0 ? `🛡️-${absorbed}` : `-${totalDealt}`, targetSide === "player", totalDealt >= 140 ? "#ff5c77" : "#fbbf24");
  }
  if (totalDealt >= 150 && typeof triggerScreenShake === "function") triggerScreenShake(180);
  if (dmg > 0) emitEvent("hp_damage", targetSide, null);
}

function chargeUnit(u, sec, sourceLabel) {
  if (u.freezeTimer > 0 || u.destroyed) return;
  u.progress = Math.min(u.cd, u.progress + sec);
  if (sourceLabel) pushLog(`[조건부] ${sourceLabel} → ${u.name} 충전 +${sec.toFixed(1)}s`, "cond", "log-cond");
  notifyUnitDelta(u, `⚡+${sec.toFixed(1)}s`, "#38bdf8");
}

function reviveDestroyedAlly(side, sourceLabel) {
  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const dead = allies.find(u => u.destroyed);
  if (!dead) return false;
  dead.destroyed = false;
  dead.castsThisBattle = 0;
  dead.progress = dead.cd * 0.75;
  notifyUnitDelta(dead, "✨부활!", "#34d399");
  pushLog(`[재생] ${sourceLabel} → ${dead.name} 부활 및 75% 충전!`, "cond", "log-cond");
  return true;
}

function registerChaosEvent(side, label) {
  battle.chaosCount[side] = (battle.chaosCount[side] || 0) + 1;
  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  allies.forEach(u => {
    if (!u.destroyed && u.cardId === "giratina") {
      u.rankBonusDmg += 55;
      notifyUnitDelta(u, `🌀+55⚔`, "#c084fc");
      chargeUnit(u, 0.6, `${label} (기라티나 반전세계 +55)`);
    }
  });
}

function emitEvent(ev, side, actorUid) {
  const key = `${side}_${ev}_${actorUid || "any"}`;
  const now = battle.time;
  if (battle.lastEventAt[key] && now - battle.lastEventAt[key] < ICD_SEC) return;
  battle.lastEventAt[key] = now;

  const allies = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const enemies = side === "player" ? battle.enemyBoard : battle.playerBoard;

  allies.forEach((u, idx) => {
    if (u.destroyed) return;
    if (ev === "ally_cast" && actorUid && actorUid !== u.uid) {
      const actorIdx = allies.findIndex(x => x.uid === actorUid);
      if (Math.abs(actorIdx - idx) === 1 && (u.cardId === "pikachu" || u.cardId === "riolu")) {
        chargeUnit(u, u.chargeBonus || 0.45, `${u.name} 인접 반응`);
      }
      if (u.rankType === "react_haste" && u.hasteTimer > 0) { u.rankBonusDmg += u.rankDmg; notifyUnitDelta(u, `+${u.rankDmg}⚔`, "#fb7185"); }
    }
    if (ev === "burn_applied" && u.cardId === "charmander") chargeUnit(u, u.chargeBonus || 0.3, `${u.name} 화상 반응`);
    if (ev === "shield_gained" && u.cardId === "onix") chargeUnit(u, u.chargeBonus || 0.55, `${u.name} 방어막 반응`);
    if (ev === "heal" && u.cardId === "chansey") {
      const sb = u.condShieldBonus || 35;
      addShield(side, sb, u.uid);
      pushLog(`[조건부] ${u.name} 회복 연동 → 방어막 +${sb}`, "cond", "log-cond");
    }
    if (ev === "hp_damage" && u.cardId === "machop") {
      chargeUnit(u, u.chargeBonus || 0.35, `${u.name} 근성`);
      u.rankBonusDmg += u.rankDmg;
      notifyUnitDelta(u, `+${u.rankDmg}⚔`, "#fb7185");
    }
  });

  if (ev === "freeze_applied") {
    enemies.forEach(u => {
      if (!u.destroyed && u.cardId === "lapras") chargeUnit(u, u.chargeBonus || 0.75, `${u.name} 빙결 반응`);
    });
  }
}

function castOnce(u, allies, enemies, isPlayer, hitIdx) {
  if (u.destroyed) return;
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";
  const st = battle.stats[u.uid];
  const activeWeather = isPlayer ? battle.playerWeather : battle.enemyWeather;

  const bandMult = hasPassive(side, "choice_band") ? 1.25 : 1;
  const evioMult = hasPassive(side, "eviolite") ? 1.35 : 1;
  const sunBoost = activeWeather === "sun" ? 1.25 : 1;
  const sandShieldBoost = activeWeather === "sand" ? 1.25 : 1;
  const isSelfHarmUnit = u.selfDmg > 0 || u.selfBurn > 0;
  const flameOrbMult = (isSelfHarmUnit && hasPassive(side, "flame_orb")) ? 1.30 : 1;
  const lifeOrbMult = hasPassive(side, "life_orb") ? 1.35 : 1;

  const isCrit = battleRng() < (u.crit + (u.tera === "fighting" ? 0.5 : 0));
  const critMult = isCrit ? 2 : 1;

  if (st) { st.casts += 1; if (isCrit) st.crits += 1; }
  u.lunge = true; u.critFlash = isCrit;
  setTimeout(() => { u.lunge = false; u.critFlash = false; }, 220);

  // 자해 기믹 처리
  if (u.selfDmg > 0) {
    applyHpDamage(side, u.selfDmg, null, `[자해] ${u.name} 반동`, true);
    registerChaosEvent(side, `${u.name} 자해`);
  }
  if (u.selfBurn > 0) {
    u.burnStacks += u.selfBurn;
    pushLog(`[자해] ${u.name} 스스로 화상 +${u.selfBurn}`, "status");
    registerChaosEvent(side, `${u.name} 자가화상`);
  }
  if (hasPassive(side, "life_orb")) {
    applyHpDamage(side, 15, null, `[생명의구슬] ${u.name} 생명력 소모`, true);
    registerChaosEvent(side, "생명의구슬");
  }

  // 날씨 전개
  if (u.setWeather) {
    if (isPlayer) { battle.playerWeather = u.setWeather; battle.playerWeatherLeft = 6.0; }
    else { battle.enemyWeather = u.setWeather; battle.enemyWeatherLeft = 6.0; }
    const wKo = { sun: "쾌청", rain: "비", sand: "모래바람", snow: "눈" }[u.setWeather] || u.setWeather;
    pushLog(`[날씨] ${u.name} → ${wKo} 6.0s 전개!`, "status", "log-sys");
  }

  // 방어막 생성
  if (u.shield > 0) {
    const sh = Math.round((u.shield + u.rankBonusShield) * evioMult * sandShieldBoost * (u.tera === "steel" ? 1.4 : 1) * critMult);
    addShield(side, sh, u.uid);
    pushLog(`${u.name} 방어막 +${sh}`, "defense", "log-def");
    emitEvent("shield_gained", side, u.uid);
  }

  // 피해 (보스로라 방어막 비례 추가타 포함)
  const myShield = isPlayer ? battle.playerShield : battle.enemyShield;
  const bashBonus = u.shieldBashRatio > 0 ? Math.round(myShield * u.shieldBashRatio) : 0;
  if (u.dmg > 0 || bashBonus > 0) {
    const rawDmg = (u.dmg + u.rankBonusDmg + bashBonus) * bandMult * sunBoost * flameOrbMult * lifeOrbMult * critMult;
    applyHpDamage(enemySide, rawDmg, u.uid, `${u.name}${isCrit ? " 급소2x" : ""}${bashBonus > 0 ? "(철벽반격)" : ""}(${hitIdx + 1}타)`);
  }

  // 회복 & 정화
  if (u.heal > 0) {
    const h = Math.round((u.heal + u.rankBonusHeal) * critMult);
    applyHeal(side, h, u.uid, false);
    pushLog(`${u.name} 회복 +${h}`, "defense", "log-def");
  }
  if (u.cleanse) {
    allies.forEach(a => { a.burnStacks = 0; a.poisonStacks = 0; a.freezeTimer = 0; });
    pushLog(`${u.name} → 아군 상태이상 정화!`, "defense", "log-def");
  }

  // 상태이상 부여
  const liveEnemies = enemies.filter(e => !e.destroyed);
  if (u.burn > 0 && liveEnemies.length) {
    const b = Math.round(u.burn * sunBoost * (u.tera === "fire" ? 1.2 : 1) * critMult);
    const t = liveEnemies[Math.floor(battleRng() * liveEnemies.length)];
    t.burnStacks += b;
    pushLog(`${u.name} → ${t.name} 화상 +${b}`, "status");
    emitEvent("burn_applied", side, u.uid);
  }
  if (u.poison > 0 && liveEnemies.length) {
    const p = Math.round(u.poison * (u.tera === "poison" ? 1.15 : 1) * critMult);
    const t = liveEnemies[Math.floor(battleRng() * liveEnemies.length)];
    t.poisonStacks += p;
    pushLog(`${u.name} → ${t.name} 맹독 +${p}`, "status");
  }
  if (u.freeze > 0 && liveEnemies.length) {
    const pool = liveEnemies.filter(e => !e.immuneCC && e.tera !== "ghost");
    if (pool.length) {
      const t = pool[Math.floor(battleRng() * pool.length)];
      t.freezeTimer = Math.max(t.freezeTimer, u.freeze);
      pushLog(`${u.name} → ${t.name} 빙결 ${u.freeze}s`, "status");
      emitEvent("freeze_applied", side, u.uid);
    }
  }

  // 인접 가속 & 인접 충전
  if (u.adjHaste > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i] && !allies[i].destroyed) allies[i].hasteTimer = Math.max(allies[i].hasteTimer, u.adjHaste); });
  }
  if (u.adjCharge > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i] && !allies[i].destroyed) chargeUnit(allies[i], u.adjCharge, `${u.name} 인접 충전`); });
  }

  // 탄약 재충전 & 재생(부활)
  if (u.reloadAmmo > 0) {
    const ammoTargets = allies.filter(a => !a.destroyed && a.maxAmmo !== null && a.ammo < a.maxAmmo);
    if (ammoTargets.length) {
      const target = ammoTargets[0];
      target.ammo = Math.min(target.maxAmmo, target.ammo + u.reloadAmmo);
      notifyUnitDelta(target, `탄약+${u.reloadAmmo}`, "#fde047");
      pushLog(`${u.name} → ${target.name} 탄약 +${u.reloadAmmo} 보충!`, "cond", "log-cond");
    }
  }
  if (u.reviveAlly > 0) {
    reviveDestroyedAlly(side, u.name);
  }

  // 랭크업 성장
  if (u.rankType === "self") { u.rankBonusDmg += u.rankDmg; u.rankBonusShield += u.rankShield; if (u.rankDmg > 0) notifyUnitDelta(u, `+${u.rankDmg}⚔`, "#fb7185"); else if (u.rankShield > 0) notifyUnitDelta(u, `+${u.rankShield}🛡`, "#38bdf8"); }
  else if (u.rankType === "adj") { const idx = allies.indexOf(u); [idx - 1, idx + 1].forEach(i => { if (allies[i] && !allies[i].destroyed) { allies[i].rankBonusDmg += u.rankDmg; notifyUnitDelta(allies[i], `+${u.rankDmg}⚔`, "#fde047"); } }); }
  else if (u.rankType === "team") { allies.forEach(a => { if (unitCanHeal(a)) { a.rankBonusHeal += u.rankHeal; notifyUnitDelta(a, `+${u.rankHeal}💚`, "#34d399"); } a.poisonStacks = Math.max(0, a.poisonStacks - 4); }); }

  emitEvent("ally_cast", side, u.uid);
}

function triggerUnit(u, allies, enemies, isPlayer) {
  if (u.destroyed) return;
  if (u.ammo !== null) { if (u.ammo <= 0) return; u.ammo -= 1; }
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";
  const activeWeather = isPlayer ? battle.playerWeather : battle.enemyWeather;

  u.castsThisBattle += 1;
  const weatherExtra = (u.cardId === "totodile" && activeWeather === "rain") ? 1 : (u.cardId === "gible" && activeWeather === "sand") ? 1 : 0;
  const totalHits = 1 + (u.multicast || 0) + weatherExtra;

  for (let h = 0; h < totalHits; h++) {
    setTimeout(() => {
      if (!battle.running || battle.playerHp <= 0 || battle.enemyHp <= 0 || u.destroyed) return;
      castOnce(u, allies, enemies, isPlayer, h);
    }, h * ICD_SEC * 1000);
  }

  // 자폭/파괴 기믹
  if (u.selfDestructAfter > 0 && u.castsThisBattle >= u.selfDestructAfter) {
    setTimeout(() => {
      if (!battle.running || u.destroyed) return;
      u.destroyed = true;
      applyHpDamage(enemySide, u.explodeDmg || 120, u.uid, `[파괴 폭발!] ${u.name} 대폭발`);
      const liveEnemies = enemies.filter(e => !e.destroyed);
      if (u.explodeBurn > 0 && liveEnemies.length) {
        liveEnemies[0].burnStacks += u.explodeBurn;
      }
      registerChaosEvent(side, `${u.name} 파괴`);
      if (hasPassive(side, "revive_herb") && !battle.reviveOrbUsed[side]) {
        battle.reviveOrbUsed[side] = true;
        reviveDestroyedAlly(side, "기력의조각");
      }
    }, Math.max(120, totalHits * ICD_SEC * 1000));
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
  if (battle.enemyWeatherLeft > 0) {
    battle.enemyWeatherLeft = Math.max(0, battle.enemyWeatherLeft - delta);
    if (battle.enemyWeatherLeft === 0) battle.enemyWeather = "none";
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
    const activeWeather = isPlayer ? battle.playerWeather : battle.enemyWeather;
    board.forEach(u => {
      if (u.destroyed) return;
      if (u.burnStacks > 0) {
        applyHpDamage(side, Math.min(u.burnStacks, 18) * delta, null, `${u.name} 화상`);
        u.burnStacks = Math.max(0, u.burnStacks - 4 * delta);
      }
      if (u.poisonStacks > 0) {
        applyHpDamage(side, Math.min(u.poisonStacks, 20) * delta, null, `${u.name} 맹독`, true);
      }
      if (u.freezeTimer > 0) { u.freezeTimer = Math.max(0, u.freezeTimer - delta); return; }
      let rate = 1;
      if (activeWeather === "rain" && (u.type === "물" || u.type === "전기")) rate *= 1.25;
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
