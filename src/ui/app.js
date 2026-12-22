let activeType = "전체";
let dragFrom = null;
let rafId = null;
let lastTs = 0;

const runState = {
  day: 1,
  hourIndex: 5,
  wins: 0,
  prestige: 20,
  gold: 12,
  shopOpen: true
};

const HOURS = ["1시 상점", "2시 이벤트", "3시 야생 PvE", "4시 상점", "5시 정비", "6시 PvP"];

const tooltipEl = (() => {
  const el = document.createElement("div");
  el.id = "hoverTooltip";
  el.className = "hover-tooltip hidden";
  document.body.appendChild(el);
  return el;
})();

function positionTooltip(e) {
  if (tooltipEl.classList.contains("hidden")) return;
  const pad = 14;
  const rect = tooltipEl.getBoundingClientRect();
  let x = e.clientX + pad;
  let y = e.clientY + pad;
  if (x + rect.width > window.innerWidth - 8) x = Math.max(8, e.clientX - rect.width - pad);
  if (y + rect.height > window.innerHeight - 8) y = Math.max(8, e.clientY - rect.height - pad);
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function showTooltip(html, e) {
  tooltipEl.innerHTML = html;
  tooltipEl.classList.remove("hidden");
  positionTooltip(e);
}

function hideTooltip() {
  tooltipEl.classList.add("hidden");
}

function dotImgHtml(src, fallback, alt, cls = "") {
  const fb = fallback ? `this.onerror=null;this.src='${fallback}';` : "this.style.display='none';";
  return `<img class="${cls}" src="${src}" alt="${alt}" onerror="${fb}" />`;
}

function unitTooltipHtml(u) {
  const totalDmg = u.dmg + u.rankBonusDmg;
  const totalShield = u.shield + u.rankBonusShield;
  const totalHeal = u.heal + u.rankBonusHeal;
  const teraLabel = TERA_TYPES.find(t => t.id === u.tera)?.label || "없음";
  const urls = spriteUrls(u, u.tier === "diamond" || u.tera !== "none");
  const extraParts = [];
  if (u.burn) extraParts.push(`화상 ${u.burn}`);
  if (u.poison) extraParts.push(`맹독 ${u.poison}`);
  if (u.freeze) extraParts.push(`빙결 ${u.freeze}s`);
  if (u.adjHaste) extraParts.push(`인접가속 ${u.adjHaste}s`);
  if (u.multicast) extraParts.push(`연속 +${u.multicast}`);
  if (u.immuneCC) extraParts.push("방해면역");
  if (u.cleanse) extraParts.push("정화");
  return `
    <div class="tt-head">
      ${dotImgHtml(urls.primary, urls.fallback, u.name)}
      <div>
        <div class="tt-title">${u.name}</div>
        <div class="tt-sub">${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]} · 쿨 ${u.cd}s</div>
      </div>
    </div>
    <div class="tt-row">피해 ${totalDmg} · 방어막 ${totalShield} · 회복 ${totalHeal} · 급소 ${Math.round(u.crit * 100)}%</div>
    ${extraParts.length ? `<div class="tt-row">${extraParts.join(" · ")}</div>` : ""}
    <div class="tt-row">테라스탈: ${teraLabel}${u.ammo !== null ? ` · PP ${u.ammo}` : ""}</div>
    ${u.cond ? `<div class="tt-cond">[조건부] ${u.cond}</div>` : ""}
  `;
}

function setupRunEncounter() {
  battle.stats = {};
  battle.lastEventAt = {};
  battle.time = 0;
  battle.riftActive = false;
  battle.playerHp = battle.playerMaxHp;
  battle.enemyHp = battle.enemyMaxHp;
  battle.leftoversTimer = 0;

  if (!battle.playerBoard.length) {
    battle.playerPassives = ["heat_rock", "leftovers"];
    battle.playerWeather = runState.day >= 3 ? "sun" : "none";
    battle.playerWeatherLeft = runState.day >= 3 ? 8 : 0;
    battle.playerBoard = [
      makeUnit("geodude", "player", "bronze", "none"),
      makeUnit("alakazam", "player", "gold", "none"),
      makeUnit("dragonite", "player", "gold", "none"),
      makeUnit("mewtwo", "player", "legendary", "none")
    ];
  }

  const isPve = runState.hourIndex === 2;
  const enemyPool = isPve
    ? [makeUnit("onix", "enemy", "bronze", "none"), makeUnit("lapras", "enemy", "silver", "none")]
    : [
        makeUnit("articuno", "enemy", "legendary", "none"),
        makeUnit("gengar", "enemy", "gold", "poison"),
        makeUnit("onix", "enemy", "gold", "none"),
        makeUnit("lapras", "enemy", "gold", "none")
      ];
  battle.enemyBoard = enemyPool;
  pushLog(`Day ${runState.day} · ${HOURS[runState.hourIndex]} 준비 완료`);
  renderAll();
}

function renderGrid(side) {
  const board = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const el = document.getElementById(side === "player" ? "playerGrid" : "enemyGrid");
  el.className = "board-grid";
  if (side === "player" && battle.playerWeather !== "none") {
    el.classList.add(`weather-${battle.playerWeather}`);
  }
  el.innerHTML = "";

  board.forEach((u, idx) => {
    const card = document.createElement("div");
    const shiny = u.tier === "diamond" || u.tera !== "none";
    card.className = [
      "unit-card",
      `span-${u.size}`,
      `tier-${u.tier}`,
      battle.selected?.side === side && battle.selected?.idx === idx ? "selected" : "",
      u.freezeTimer > 0 ? "status-freeze" : "",
      u.paralyzeTimer > 0 ? "status-paralyze" : "",
      u.hasteTimer > 0 ? "status-haste" : "",
      u.lunge ? "lunge" : "",
      u.critFlash ? "crit-flash" : ""
    ].filter(Boolean).join(" ");
    card.draggable = side === "player";

    const urls = spriteUrls(u, shiny);
    const pct = Math.min(100, (u.progress / u.cd) * 100);
    card.innerHTML = `
      <div class="sprite-wrap">${dotImgHtml(urls.primary, urls.fallback, u.name)}</div>
      <div class="unit-name">${u.name}</div>
      <div class="unit-stats">${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]}${u.ammo !== null ? ` · PP${u.ammo}` : ""}</div>
      <div class="rank-badges">
        ${u.rankBonusDmg ? `<span class="rbadge">+${u.rankBonusDmg}공</span>` : ""}
        ${u.rankBonusShield ? `<span class="rbadge">+${u.rankBonusShield}방</span>` : ""}
        ${u.tera !== "none" ? `<span class="rbadge tera">테라:${u.tera}</span>` : ""}
      </div>
      <div class="cd-track"><div class="cd-fill" style="width:${pct}%"></div></div>
    `;

    card.addEventListener("mouseenter", e => {
      renderInspector(side, idx);
      showTooltip(unitTooltipHtml(u), e);
    });
    card.addEventListener("mousemove", positionTooltip);
    card.addEventListener("mouseleave", hideTooltip);
    card.addEventListener("click", () => {
      if (side === "player" && battle.selected?.side === "player" && battle.selected.idx !== idx) {
        const [moved] = battle.playerBoard.splice(battle.selected.idx, 1);
        battle.playerBoard.splice(idx, 0, moved);
        battle.selected = { side: "player", idx };
        renderAll();
        return;
      }
      battle.selected = { side, idx };
      renderInspector(side, idx);
      renderAll();
    });

    if (side === "player") {
      card.addEventListener("dragstart", () => { dragFrom = idx; hideTooltip(); });
      card.addEventListener("dragover", e => { e.preventDefault(); card.classList.add("drag-over"); });
      card.addEventListener("dragleave", () => card.classList.remove("drag-over"));
      card.addEventListener("drop", e => {
        e.preventDefault();
        card.classList.remove("drag-over");
        if (dragFrom === null || dragFrom === idx) return;
        const [moved] = battle.playerBoard.splice(dragFrom, 1);
        battle.playerBoard.splice(idx, 0, moved);
        dragFrom = null;
        renderAll();
      });
    }
    el.appendChild(card);
  });

  const rem = MAX_SLOTS - boardUsed(board);
  if (rem > 0) {
    const empty = document.createElement("div");
    empty.className = "empty-slot";
    empty.style.gridColumn = `span ${rem}`;
    empty.textContent = `+ ${rem}칸 여유`;
    el.appendChild(empty);
  }
}

function renderInspector(side, idx) {
  const box = document.getElementById("inspectorBox");
  const board = side === "player" ? battle.playerBoard : battle.enemyBoard;
  const u = board[idx];
  if (!u) {
    box.textContent = "카드에 마우스를 올리면 옆에 능력치 툴팁이 뜨고, 클릭하면 조작할 수 있습니다.";
    return;
  }
  box.innerHTML = `
    <strong>${u.name}</strong> (${u.type} · ${u.size}칸 · 쿨 ${u.cd}s)<br/>
    피해 ${u.dmg + u.rankBonusDmg} · 방어막 ${u.shield + u.rankBonusShield} · 회복 ${u.heal + u.rankBonusHeal} · 급소 ${Math.round(u.crit * 100)}%<br/>
    ${u.cond ? `<span class="log-cond">[조건부] ${u.cond}</span>` : ""}
    ${side === "player" ? `
      <div class="inspector-actions">
        <button id="actLeft">◀ 좌측</button>
        <button id="actRight">우측 ▶</button>
        <button id="actTier">진화/티어업</button>
        <select id="actTera">${TERA_TYPES.map(t => `<option value="${t.id}" ${u.tera === t.id ? "selected" : ""}>${t.label}</option>`).join("")}</select>
        <button id="actRemove">제거</button>
      </div>
    ` : ""}
  `;
  if (side === "player") {
    document.getElementById("actLeft").onclick = () => {
      if (idx > 0) { [battle.playerBoard[idx - 1], battle.playerBoard[idx]] = [battle.playerBoard[idx], battle.playerBoard[idx - 1]]; battle.selected.idx = idx - 1; renderAll(); }
    };
    document.getElementById("actRight").onclick = () => {
      if (idx < battle.playerBoard.length - 1) { [battle.playerBoard[idx + 1], battle.playerBoard[idx]] = [battle.playerBoard[idx], battle.playerBoard[idx + 1]]; battle.selected.idx = idx + 1; renderAll(); }
    };
    document.getElementById("actTier").onclick = () => {
      const i = TIERS.indexOf(u.tier);
      if (i < TIERS.length - 1) { u.tier = TIERS[i + 1]; u.dmg = Math.round(u.dmg * 1.18); renderAll(); renderInspector(side, idx); }
    };
    document.getElementById("actTera").onchange = e => { u.tera = e.target.value; renderAll(); };
    document.getElementById("actRemove").onclick = () => { battle.playerBoard.splice(idx, 1); battle.selected = null; hideTooltip(); renderAll(); box.textContent = "제거됨"; };
  }
}

function passiveBadgeHtml(p) {
  return `<span class="passive-badge-item">${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name}</span></span>`;
}

function renderPassives() {
  const pList = battle.playerPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  const eList = battle.enemyPassives.map(id => PASSIVES.find(p => p.id === id)).filter(Boolean);
  document.getElementById("playerPassives").innerHTML = pList.length ? `<span class="passive-badges">${pList.map(passiveBadgeHtml).join("")}</span>` : "없음";
  document.getElementById("enemyPassives").innerHTML = eList.length ? `<span class="passive-badges">${eList.map(passiveBadgeHtml).join("")}</span>` : "없음";

  const pool = document.getElementById("passivePool");
  pool.innerHTML = "";
  PASSIVES.forEach(p => {
    const active = battle.playerPassives.includes(p.id);
    const btn = document.createElement("button");
    btn.className = `passive-chip ${active ? "active" : ""}`;
    btn.innerHTML = `${dotImgHtml(p.img, p.fallback, p.name)}<span>${p.name}</span>`;
    const ttHtml = `<div class="tt-title">${p.name}</div><div class="tt-desc">${p.desc}</div><div class="tt-sub">클릭하여 장착/해제 (최대 4개)</div>`;
    btn.addEventListener("mouseenter", e => showTooltip(ttHtml, e));
    btn.addEventListener("mousemove", positionTooltip);
    btn.addEventListener("mouseleave", hideTooltip);
    btn.onclick = () => {
      if (active) battle.playerPassives = battle.playerPassives.filter(x => x !== p.id);
      else if (battle.playerPassives.length < 4) battle.playerPassives.push(p.id);
      if (runState.day >= 3) {
        if (p.id === "heat_rock" && !active) { battle.playerWeather = "sun"; battle.playerWeatherLeft = 8; }
        if (p.id === "damp_rock" && !active) { battle.playerWeather = "rain"; battle.playerWeatherLeft = 8; }
        if (p.id === "icy_rock" && !active) { battle.playerWeather = "snow"; battle.playerWeatherLeft = 8; }
      }
      renderAll();
    };
    pool.appendChild(btn);
  });
}

function renderFilters() {
  const types = ["전체", ...new Set(CARDS.map(c => c.type))];
  const wrap = document.getElementById("typeFilters");
  wrap.innerHTML = "";
  types.forEach(t => {
    const b = document.createElement("button");
    b.textContent = t;
    if (t === activeType) b.className = "primary";
    b.onclick = () => { activeType = t; renderFilters(); renderPool(); };
    wrap.appendChild(b);
  });
}

function renderPool() {
  const pool = document.getElementById("poolGrid");
  pool.innerHTML = "";
  CARDS.filter(c => activeType === "전체" || c.type === activeType).forEach(c => {
    const btn = document.createElement("button");
    btn.className = "pool-card";
    const urls = spriteUrls(c, c.tier === "diamond");
    btn.innerHTML = `${dotImgHtml(urls.primary, urls.fallback, c.name)}<strong>${c.name}</strong><span class="muted">${c.type} · ${c.size}칸 · ${c.cost}G</span>`;
    const ttHtml = `
      <div class="tt-head">${dotImgHtml(urls.primary, urls.fallback, c.name)}<div><div class="tt-title">${c.name}</div><div class="tt-sub">${c.type} · ${c.size}칸 · ${c.cost}G · 쿨 ${c.cd}s</div></div></div>
      <div class="tt-row">피해 ${c.dmg || 0} · 방어막 ${c.shield || 0} · 회복 ${c.heal || 0} · 급소 ${Math.round((c.crit || 0.08) * 100)}%</div>
      ${c.cond ? `<div class="tt-cond">[조건부] ${c.cond}</div>` : ""}
    `;
    btn.addEventListener("mouseenter", e => showTooltip(ttHtml, e));
    btn.addEventListener("mousemove", positionTooltip);
    btn.addEventListener("mouseleave", hideTooltip);
    btn.onclick = () => {
      if (battle.running) return;
      if (runState.gold < c.cost) { pushLog("골드가 부족합니다."); return; }
      if (boardUsed(battle.playerBoard) + c.size > MAX_SLOTS) { pushLog("내 보드 10칸이 가득 찼습니다."); return; }
      runState.gold -= c.cost;
      battle.playerBoard.push(makeUnit(c.id, "player"));
      renderAll();
    };
    pool.appendChild(btn);
  });
}

function renderLog() {
  const box = document.getElementById("battleLog");
  box.innerHTML = battle.logs.map(l => `<div class="${l.cls}">[${l.time}s] ${l.msg}</div>`).join("");
}

function renderAll() {
  renderGrid("player");
  renderGrid("enemy");
  renderPassives();
  document.getElementById("dayText").textContent = runState.day;
  document.getElementById("hourText").textContent = HOURS[runState.hourIndex];
  document.getElementById("winsText").textContent = runState.wins;
  document.getElementById("hpPrestigeText").textContent = runState.prestige;
  document.getElementById("goldText").textContent = runState.gold;
  document.getElementById("shopPanel").style.display = runState.shopOpen ? "block" : "none";
  document.getElementById("playerHpText").textContent = `HP ${Math.round(battle.playerHp)} / ${battle.playerMaxHp}`;
  document.getElementById("enemyHpText").textContent = `HP ${Math.round(battle.enemyHp)} / ${battle.enemyMaxHp}`;
  document.getElementById("timerText").textContent = `${battle.time.toFixed(1)}s`;
  const wLabel = { none: "없음 (Day 3+ 해금)", sun: "쾌청", rain: "비", sand: "모래바람", snow: "눈" }[battle.playerWeather];
  document.getElementById("weatherText").textContent = battle.playerWeatherLeft > 0 ? `${wLabel} (${battle.playerWeatherLeft.toFixed(1)}s)` : wLabel;
  document.getElementById("statusBanner").textContent = battle.running ? (battle.paused ? "일시정지" : "전투 중") : "대기 중";
  document.getElementById("riftBadge").classList.toggle("hidden", !battle.riftActive);
  document.querySelector(".arena-card").classList.toggle("rift-active", battle.riftActive);
}

function finishRunOutcome() {
  const playerWin = battle.enemyHp <= 0 || (battle.playerHp <= 0 && battle.enemyHp <= 0);
  if (playerWin) {
    runState.wins += 1;
    runState.gold += 8;
    pushLog(`승리! (+8G, 현재 ${runState.wins}/10승)`);
  } else {
    runState.prestige = Math.max(0, runState.prestige - runState.day);
    runState.gold += 5;
    pushLog(`패배! 프레스티지 -${runState.day} (남은 ${runState.prestige})`);
  }
  if (runState.wins >= 10) pushLog("여정 우승! 10승 달성!");
  else if (runState.prestige <= 0) pushLog("프레스티지 소진! 초기화로 새 여정을 시작하세요.");
}

function openRecap() {
  const rows = Object.values(battle.stats).sort((a, b) => b.dmg - a.dmg);
  const maxDmg = Math.max(1, ...rows.map(r => r.dmg));
  document.getElementById("recapBody").innerHTML = rows.map(r => `
    <div class="recap-row">
      <div><strong>${r.name}</strong> (${r.side === "player" ? "아군" : "상대"}) — 피해 ${r.dmg} · 방어막 ${r.shield} · 회복 ${r.heal} · 급소 ${r.crits}/${r.casts}</div>
      <div class="recap-bar"><div style="width:${(r.dmg / maxDmg) * 100}%"></div></div>
    </div>
  `).join("");
  document.getElementById("recapDialog").showModal();
}

function loop(ts) {
  if (!lastTs) lastTs = ts;
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  stepBattle(dt);
  renderAll();
  if (battle.running) {
    rafId = requestAnimationFrame(loop);
  } else if (battle.playerHp <= 0 || battle.enemyHp <= 0) {
    finishRunOutcome();
    renderAll();
    openRecap();
  }
}

const origStep = stepBattle;
stepBattle = function(dt) {
  const wasRunning = battle.running;
  const prevOpen = openRecap;
  window.openRecap = () => {};
  origStep(dt);
  window.openRecap = prevOpen;
  if (wasRunning && !battle.running) {
    finishRunOutcome();
    renderAll();
    openRecap();
  }
};

document.getElementById("btnStart").onclick = () => {
  if (battle.running) return;
  battle.running = true;
  battle.paused = false;
  lastTs = 0;
  rafId = requestAnimationFrame(loop);
};
document.getElementById("btnPause").onclick = () => { battle.paused = !battle.paused; renderAll(); };
document.getElementById("btnReset").onclick = () => {
  cancelAnimationFrame(rafId);
  battle.running = false;
  battle.playerBoard = [];
  runState.day = 1; runState.hourIndex = 5; runState.wins = 0; runState.prestige = 20; runState.gold = 12;
  setupRunEncounter();
};
document.getElementById("btnRecap").onclick = openRecap;
document.getElementById("btnClearLog").onclick = () => { battle.logs = []; renderLog(); };
document.getElementById("btnShop").onclick = () => { runState.shopOpen = !runState.shopOpen; renderAll(); };
document.getElementById("btnReroll").onclick = () => {
  if (runState.gold < 2) { pushLog("리롤 골드(2G)가 부족합니다."); return; }
  runState.gold -= 2;
  CARDS.sort(() => Math.random() - 0.5);
  renderPool();
  renderAll();
};
document.getElementById("btnNextPhase").onclick = () => {
  if (battle.running) return;
  runState.hourIndex = (runState.hourIndex + 1) % HOURS.length;
  if (runState.hourIndex === 0) { runState.day += 1; runState.gold += 6; }
  setupRunEncounter();
};

renderFilters();
renderPool();
setupRunEncounter();
