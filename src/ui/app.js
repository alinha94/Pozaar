let activeType = "전체";
let dragFrom = null;
let rafId = null;
let lastTs = 0;

function applyPreset(name) {
  battle.stats = {};
  battle.lastEventAt = {};
  battle.time = 0;
  battle.riftActive = false;
  battle.playerHp = battle.playerMaxHp;
  battle.enemyHp = battle.enemyMaxHp;
  battle.leftoversTimer = 0;

  if (name === "multicast") {
    battle.playerPassives = ["damp_rock", "choice_band"];
    battle.playerWeather = "rain";
    battle.playerWeatherLeft = 8;
    battle.playerBoard = [
      makeUnit("cloyster", "player", "diamond", "stellar"),
      makeUnit("pidgeot", "player", "gold", "none"),
      makeUnit("pikachu", "player", "gold", "none"),
      makeUnit("sitrus_berry", "player", "bronze", "none")
    ];
  } else if (name === "crit") {
    battle.playerPassives = ["choice_band", "eviolite"];
    battle.playerBoard = [
      makeUnit("mewtwo", "player", "legendary", "fighting"),
      makeUnit("machamp", "player", "gold", "fighting"),
      makeUnit("dragonite", "player", "diamond", "none")
    ];
  } else if (name === "weather") {
    battle.playerPassives = ["heat_rock", "leftovers"];
    battle.playerWeather = "sun";
    battle.playerWeatherLeft = 8;
    battle.playerBoard = [
      makeUnit("charmander", "player", "gold", "fire"),
      makeUnit("venusaur", "player", "gold", "none"),
      makeUnit("chansey", "player", "silver", "steel"),
      makeUnit("lum_berry", "player", "bronze", "none")
    ];
  } else {
    battle.playerPassives = ["heat_rock", "leftovers"];
    battle.playerWeather = "sun";
    battle.playerWeatherLeft = 8;
    battle.playerBoard = [
      makeUnit("geodude", "player", "bronze", "none"),
      makeUnit("alakazam", "player", "gold", "none"),
      makeUnit("dragonite", "player", "gold", "none"),
      makeUnit("mewtwo", "player", "legendary", "none")
    ];
  }

  battle.enemyBoard = [
    makeUnit("articuno", "enemy", "legendary", "none"),
    makeUnit("gengar", "enemy", "gold", "poison"),
    makeUnit("onix", "enemy", "gold", "none"),
    makeUnit("lapras", "enemy", "gold", "none")
  ];
  pushLog(`프리셋 적용: ${name}`);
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

    const url = battle.showSprites ? spriteUrl(u, shiny) : null;
    const pct = Math.min(100, (u.progress / u.cd) * 100);
    card.innerHTML = `
      <div class="sprite-wrap">
        ${url ? `<img src="${url}" alt="${u.name}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'emoji-fallback',textContent:'${u.emoji}'}))" />` : `<span class="emoji-fallback">${u.emoji}</span>`}
      </div>
      <div class="unit-name">${u.name}</div>
      <div class="unit-stats">${u.type} · ${u.size}칸 · ${TIER_LABEL[u.tier]}${u.ammo !== null ? ` · 탄${u.ammo}` : ""}</div>
      <div class="rank-badges">
        ${u.rankBonusDmg ? `<span class="rbadge">⚔️+${u.rankBonusDmg}</span>` : ""}
        ${u.rankBonusShield ? `<span class="rbadge">🛡️+${u.rankBonusShield}</span>` : ""}
        ${u.tera !== "none" ? `<span class="rbadge tera">테라:${u.tera}</span>` : ""}
      </div>
      <div class="cd-track"><div class="cd-fill" style="width:${pct}%"></div></div>
    `;

    card.addEventListener("mouseenter", () => renderInspector(side, idx));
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
      card.addEventListener("dragstart", () => { dragFrom = idx; });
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
    box.textContent = "카드를 클릭하거나 호버하면 상세 정보가 표시됩니다.";
    return;
  }
  box.innerHTML = `
    <strong>${u.emoji} ${u.name}</strong> (${u.type} · ${u.size}칸 · 쿨 ${u.cd}s)<br/>
    피해 ${u.dmg} · 방어막 ${u.shield} · 회복 ${u.heal} · 급소 ${Math.round(u.crit * 100)}%<br/>
    ${u.cond ? `<span class="log-cond">조건부: ${u.cond}</span><br/>` : ""}
    <span class="muted">${u.desc}</span>
    ${side === "player" ? `
      <div class="inspector-actions">
        <button id="actLeft">◀ 좌측</button>
        <button id="actRight">우측 ▶</button>
        <button id="actTier">티어업</button>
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
    document.getElementById("actRemove").onclick = () => { battle.playerBoard.splice(idx, 1); battle.selected = null; renderAll(); box.textContent = "제거됨"; };
  }
}

function renderPassives() {
  document.getElementById("playerPassives").textContent = battle.playerPassives.map(id => PASSIVES.find(p => p.id === id)?.name).join(", ") || "없음";
  document.getElementById("enemyPassives").textContent = battle.enemyPassives.map(id => PASSIVES.find(p => p.id === id)?.name).join(", ") || "없음";

  const pool = document.getElementById("passivePool");
  pool.innerHTML = "";
  PASSIVES.forEach(p => {
    const active = battle.playerPassives.includes(p.id);
    const btn = document.createElement("button");
    btn.className = `passive-chip ${active ? "active" : ""}`;
    btn.title = p.desc;
    btn.textContent = `${p.name} (${p.desc})`;
    btn.onclick = () => {
      if (active) battle.playerPassives = battle.playerPassives.filter(x => x !== p.id);
      else if (battle.playerPassives.length < 4) battle.playerPassives.push(p.id);
      if (p.id === "heat_rock" && !active) { battle.playerWeather = "sun"; battle.playerWeatherLeft = 8; }
      if (p.id === "damp_rock" && !active) { battle.playerWeather = "rain"; battle.playerWeatherLeft = 8; }
      if (p.id === "icy_rock" && !active) { battle.playerWeather = "snow"; battle.playerWeatherLeft = 8; }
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
    btn.innerHTML = `<strong>${c.emoji} ${c.name}</strong><span class="muted">${c.type} · ${c.size}칸 · ${c.cd}s</span>`;
    btn.onclick = () => {
      if (boardUsed(battle.playerBoard) + c.size > MAX_SLOTS) {
        pushLog("내 보드 10칸이 가득 찼습니다.");
        return;
      }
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
  document.getElementById("playerHpText").textContent = `HP ${Math.round(battle.playerHp)} / ${battle.playerMaxHp}`;
  document.getElementById("enemyHpText").textContent = `HP ${Math.round(battle.enemyHp)} / ${battle.enemyMaxHp}`;
  document.getElementById("timerText").textContent = `${battle.time.toFixed(1)}s`;
  const wLabel = { none: "없음", sun: "☀️ 쾌청", rain: "🌧️ 비", sand: "🏜️ 모래바람", snow: "❄️ 눈" }[battle.playerWeather];
  document.getElementById("weatherText").textContent = battle.playerWeatherLeft > 0 ? `${wLabel} (${battle.playerWeatherLeft.toFixed(1)}s)` : wLabel;
  document.getElementById("statusBanner").textContent = battle.running ? (battle.paused ? "일시정지" : "전투 중") : "대기 중";
  document.getElementById("riftBadge").classList.toggle("hidden", !battle.riftActive);
  document.querySelector(".arena-card").classList.toggle("rift-active", battle.riftActive);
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
  if (battle.running) rafId = requestAnimationFrame(loop);
}

document.getElementById("btnStart").onclick = () => {
  if (battle.running) return;
  battle.running = true;
  battle.paused = false;
  lastTs = 0;
  rafId = requestAnimationFrame(loop);
};
document.getElementById("btnPause").onclick = () => { battle.paused = !battle.paused; renderAll(); };
document.getElementById("btnReset").onclick = () => { cancelAnimationFrame(rafId); battle.running = false; applyPreset("rankup"); };
document.getElementById("btnRecap").onclick = openRecap;
document.getElementById("btnClearLog").onclick = () => { battle.logs = []; renderLog(); };
document.getElementById("btnSpriteToggle").onclick = e => {
  battle.showSprites = !battle.showSprites;
  e.target.textContent = `🖼️ 도트: ${battle.showSprites ? "ON" : "OFF"}`;
  renderAll();
};
document.querySelectorAll("[data-preset]").forEach(btn => {
  btn.onclick = () => { cancelAnimationFrame(rafId); battle.running = false; applyPreset(btn.dataset.preset); };
});

renderFilters();
renderPool();
applyPreset("rankup");
