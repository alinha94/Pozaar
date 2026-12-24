const fxState = { particles: [], popups: [] };

function spawnFloatingText(text, isPlayerTarget, color = "#fde047") {
  const canvas = document.getElementById("fxCanvas");
  if (!canvas) return;
  const w = canvas.clientWidth || 900;
  const h = canvas.clientHeight || 420;
  const x = w * (0.22 + Math.random() * 0.56);
  const y = isPlayerTarget ? h * 0.72 : h * 0.34;
  fxState.popups.push({ text, x, y, vy: -36, life: 0.95, maxLife: 0.95, color });
}

function triggerScreenShake(ms = 220) {
  const card = document.getElementById("arenaCard");
  if (!card) return;
  card.classList.add("shake");
  setTimeout(() => card.classList.remove("shake"), ms);
}

function tickCanvasFx(dt, weather) {
  const canvas = document.getElementById("fxCanvas");
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w === 0 || h === 0) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (weather && weather !== "none" && fxState.particles.length < 48) {
    fxState.particles.push({
      x: Math.random() * w,
      y: -10,
      vx: weather === "rain" ? -40 : weather === "sand" ? 75 : (Math.random() - 0.5) * 20,
      vy: weather === "rain" ? 290 : weather === "sand" ? 95 : weather === "snow" ? 55 : 22,
      r: weather === "snow" ? 2.5 : 2,
      weather
    });
  }

  for (let i = fxState.particles.length - 1; i >= 0; i--) {
    const p = fxState.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > h + 12 || p.x < -20 || p.x > w + 20) { fxState.particles.splice(i, 1); continue; }
    ctx.save();
    if (p.weather === "rain") {
      ctx.strokeStyle = "rgba(125, 211, 252, 0.45)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y + 10); ctx.stroke();
    } else if (p.weather === "sun") {
      ctx.fillStyle = "rgba(253, 224, 71, 0.35)";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 1.2, 0, Math.PI * 2); ctx.fill();
    } else if (p.weather === "sand") {
      ctx.fillStyle = "rgba(217, 167, 96, 0.42)"; ctx.fillRect(p.x, p.y, 5, 2);
    } else {
      ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  for (let i = fxState.popups.length - 1; i >= 0; i--) {
    const pop = fxState.popups[i];
    pop.life -= dt; pop.y += pop.vy * dt;
    if (pop.life <= 0) { fxState.popups.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
    ctx.font = "800 14px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.strokeStyle = "rgba(0, 0, 0, 0.85)"; ctx.lineWidth = 3;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color; ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}


function spawnUnitFloatingDelta(uid, text, color = "#fde047") {
  const canvas = document.getElementById("fxCanvas");
  const card = document.querySelector(`.unit-card[data-tt-uid="${uid}"]`);
  if (!canvas || !card) return;
  const cRect = canvas.getBoundingClientRect();
  const uRect = card.getBoundingClientRect();
  const x = (uRect.left - cRect.left) + uRect.width * 0.5 + (Math.random() - 0.5) * 16;
  const y = (uRect.top - cRect.top) + 14;
  fxState.popups.push({ text, x, y, vy: -28, life: 0.9, maxLife: 0.9, color });
}
