const MAX_SLOTS = 10;
const COOL_FLOOR = 1.0;
const ICD_SEC = 0.25;

const battle = {
  running: false,
  paused: false,
  showSprites: true,
  time: 0,
  riftActive: false,
  playerHp: 1200,
  enemyHp: 1200,
  playerMaxHp: 1200,
  enemyMaxHp: 1200,
  playerWeather: "none",
  playerWeatherLeft: 0,
  playerPassives: ["heat_rock", "leftovers"],
  enemyPassives: ["icy_rock"],
  playerBoard: [],
  enemyBoard: [],
  selected: null,
  logs: [],
  stats: {},
  lastEventAt: {},
  leftoversTimer: 0
};

function makeUnit(cardId, side, tierOverride, tera = "none") {
  const base = CARDS.find(c => c.id === cardId) || CARDS[0];
  const uid = `${side}_${base.id}_${Math.random().toString(36).slice(2, 7)}`;
  const tier = tierOverride || base.tier || "bronze";
  battle.stats[uid] = { name: base.name, side, dmg: 0, heal: 0, shield: 0, casts: 0, crits: 0 };
  return {
    uid,
    side,
    cardId: base.id,
    slug: base.slug,
    emoji: base.emoji,
    name: base.name,
    type: base.type,
    size: base.size,
    cd: Math.max(COOL_FLOOR, base.cd),
    dmg: base.dmg || 0,
    shield: base.shield || 0,
    heal: base.heal || 0,
    burn: base.burn || 0,
    poison: base.poison || 0,
    freeze: base.freeze || 0,
    crit: base.crit || 0.08,
    adjHaste: base.adjHaste || 0,
    multicast: base.multicast || 0,
    immuneCC: !!base.immuneCC,
    cleanse: !!base.cleanse,
    rankType: base.rankType || "none",
    rankDmg: base.rankDmg || 0,
    rankShield: base.rankShield || 0,
    rankHeal: base.rankHeal || 0,
    cond: base.cond || "",
    desc: base.desc || "",
    tier,
    tera,
    progress: 0,
    ammo: base.ammo ?? null,
    rankBonusDmg: 0,
    rankBonusShield: 0,
    rankBonusHeal: 0,
    hasteTimer: 0,
    freezeTimer: 0,
    paralyzeTimer: 0,
    burnStacks: 0,
    poisonStacks: 0,
    lunge: false,
    critFlash: false
  };
}

function boardUsed(board) {
  return board.reduce((s, u) => s + u.size, 0);
}

function pushLog(msg, cls = "") {
  battle.logs.unshift({ time: battle.time.toFixed(1), msg, cls });
  if (battle.logs.length > 100) battle.logs.pop();
  renderLog();
}

function hasPassive(side, id) {
  return (side === "player" ? battle.playerPassives : battle.enemyPassives).includes(id);
}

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
  pushLog(`${label} → ${dmg} 실제 피해`, "log-crit");
  emitEvent("hp_damage", targetSide, null);
}

function chargeUnit(u, sec, sourceLabel) {
  if (u.freezeTimer > 0) return;
  u.progress = Math.min(u.cd, u.progress + sec);
  if (sourceLabel) pushLog(`[조건부] ${sourceLabel} → ${u.name} 충전 +${sec.toFixed(1)}s`, "log-cond");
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
      if (Math.abs(actorIdx - idx) === 1 && u.cardId === "pikachu") {
        chargeUnit(u, 0.5, "피카츄 인접 발동");
      }
      if (u.rankType === "react_haste" && u.hasteTimer > 0) {
        u.rankBonusDmg += u.rankDmg;
      }
    }
    if (ev === "burn_applied" && u.cardId === "charmander") {
      u.progress = Math.min(u.cd, u.progress + 0.3);
    }
    if (ev === "shield_gained" && u.cardId === "onix") {
      chargeUnit(u, 0.6, "롱스톤 방어막");
    }
    if (ev === "heal" && u.cardId === "chansey") {
      u.rankBonusShield += 25;
      pushLog(`[조건부] 럭키 회복 연동 → 방어막 +25`, "log-cond");
    }
    if (ev === "hp_damage" && u.cardId === "machamp") {
      chargeUnit(u, 0.4, "괴력몬 근성");
      u.rankBonusDmg += u.rankDmg;
    }
  });

  if (ev === "freeze_applied") {
    enemies.forEach(u => {
      if (u.cardId === "lapras") chargeUnit(u, 0.8, "라프라스 빙결 반응");
    });
  }
}

function castOnce(u, allies, enemies, isPlayer, hitIdx) {
  const side = isPlayer ? "player" : "enemy";
  const enemySide = isPlayer ? "enemy" : "player";
  const st = battle.stats[u.uid];

  const bandMult = hasPassive(side, "choice_band") ? 1.25 : 1;
  const evioMult = hasPassive(side, "eviolite") ? 1.35 : 1;
  const sunBoost = (side === "player" && battle.playerWeather === "sun") ? 1.25 : 1;

  let critRate = u.crit + (u.tera === "fighting" ? 0.5 : 0);
  const isCrit = Math.random() < critRate;
  const critMult = isCrit ? 2 : 1;

  if (st) {
    st.casts += 1;
    if (isCrit) st.crits += 1;
  }
  u.lunge = true;
  u.critFlash = isCrit;
  setTimeout(() => { u.lunge = false; u.critFlash = false; }, 220);

  if (u.dmg > 0) {
    const raw = (u.dmg + u.rankBonusDmg) * bandMult * sunBoost * critMult;
    applyHpDamage(enemySide, raw, u.uid, `${u.name}${isCrit ? " 💥급소2x" : ""}(${hitIdx + 1}타)`);
  }
  if (u.shield > 0) {
    const teraShield = u.tera === "steel" ? 1.4 : 1;
    const sh = Math.round((u.shield + u.rankBonusShield) * evioMult * teraShield * critMult);
    if (st) st.shield += sh;
    pushLog(`${u.name} 🛡️방어막 +${sh}`);
    emitEvent("shield_gained", side, u.uid);
  }
  if (u.heal > 0) {
    const h = Math.round((u.heal + u.rankBonusHeal) * critMult);
    applyHeal(side, h, u.uid, false);
    pushLog(`${u.name} 💚회복 +${h}`);
  }
  if (u.burn > 0 && enemies.length) {
    const teraBurn = u.tera === "fire" ? 1.2 : 1;
    const b = Math.round(u.burn * sunBoost * teraBurn * critMult);
    const t = enemies[Math.floor(Math.random() * enemies.length)];
    t.burnStacks += b;
    emitEvent("burn_applied", side, u.uid);
  }
  if (u.poison > 0 && enemies.length) {
    const teraPois = u.tera === "poison" ? 1.15 : 1;
    const p = Math.round(u.poison * teraPois * critMult);
    const t = enemies[Math.floor(Math.random() * enemies.length)];
    t.poisonStacks += p;
  }
  if (u.freeze > 0 && enemies.length) {
    const pool = enemies.filter(e => !e.immuneCC && e.tera !== "ghost");
    if (pool.length) {
      const t = pool[Math.floor(Math.random() * pool.length)];
      t.freezeTimer = Math.max(t.freezeTimer, u.freeze);
      emitEvent("freeze_applied", side, u.uid);
    }
  }
  if (u.adjHaste > 0) {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => {
      if (allies[i]) allies[i].hasteTimer = Math.max(allies[i].hasteTimer, u.adjHaste);
    });
  }

  // 7종 랭크업 역할 분리
  if (u.rankType === "self") {
    u.rankBonusDmg += u.rankDmg;
    u.rankBonusShield += u.rankShield;
  } else if (u.rankType === "adj") {
    const idx = allies.indexOf(u);
    [idx - 1, idx + 1].forEach(i => { if (allies[i]) allies[i].rankBonusDmg += u.rankDmg; });
  } else if (u.rankType === "team") {
    allies.forEach(a => { a.rankBonusHeal += u.rankHeal; a.poisonStacks = Math.max(0, a.poisonStacks - 4); });
  }

  emitEvent("ally_cast", side, u.uid);
}

function triggerUnit(u, allies, enemies, isPlayer) {
  if (u.ammo !== null) {
    if (u.ammo <= 0) return;
    u.ammo -= 1;
  }
  const extra = (u.multicast || 0) + (u.tera === "stellar" ? 1 : 0) +
    (u.cardId === "pikachu" && battle.playerWeather === "rain" ? 1 : 0);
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

  // 먹다남은음식 (4초마다 applyHeal 경유 → 럭키 연동)
  if (hasPassive("player", "leftovers")) {
    battle.leftoversTimer += delta;
    if (battle.leftoversTimer >= 4.0) {
      battle.leftoversTimer -= 4.0;
      applyHeal("player", 65, null, false);
      pushLog("먹다남은음식 → 아군 HP +65 회복");
    }
  }

  // 25초 시공의 균열 (장기전 강제 결판)
  if (battle.time >= 25) {
    battle.riftActive = true;
    const riftDmg = 55 * delta;
    battle.playerHp = Math.max(0, battle.playerHp - riftDmg);
    battle.enemyHp = Math.max(0, battle.enemyHp - riftDmg);
  }

  const tickSide = (board, enemies, isPlayer) => {
    const side = isPlayer ? "player" : "enemy";
    board.forEach(u => {
      if (u.burnStacks > 0) {
        const bDmg = Math.min(u.burnStacks, 18) * delta;
        applyHpDamage(side, bDmg, null, `${u.name} 화상`);
        u.burnStacks = Math.max(0, u.burnStacks - 4 * delta);
      }
      if (u.poisonStacks > 0) {
        const pDmg = Math.min(u.poisonStacks, 20) * delta;
        applyHpDamage(side, pDmg, null, `${u.name} 맹독`);
      }
      if (u.freezeTimer > 0) {
        u.freezeTimer = Math.max(0, u.freezeTimer - delta);
        return;
      }
      let rate = 1;
      if (u.paralyzeTimer > 0) {
        u.paralyzeTimer = Math.max(0, u.paralyzeTimer - delta);
        rate *= 0.5;
      }
      if (u.hasteTimer > 0) {
        u.hasteTimer = Math.max(0, u.hasteTimer - delta);
        rate *= 2;
      }
      u.progress += delta * rate;
      if (u.progress >= u.cd) {
        u.progress -= u.cd;
        triggerUnit(u, board, enemies, isPlayer);
      }
    });
  };

  tickSide(battle.playerBoard, battle.enemyBoard, true);
  if (battle.playerHp > 0 && battle.enemyHp > 0) {
    tickSide(battle.enemyBoard, battle.playerBoard, false);
  }

  if (battle.playerHp <= 0 || battle.enemyHp <= 0) {
    battle.running = false;
    const res = battle.enemyHp <= 0 && battle.playerHp <= 0 ? "무승부" : battle.enemyHp <= 0 ? "승리!" : "패배";
    pushLog(`전투 종료 — ${res}`);
    openRecap();
  }
}
