const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
let shipX = canvas.width / 2;
let score = 0;
let alive = true;
const keys = {};
const rocks = [];

function spawnRock() {
  rocks.push({
    x: Math.random() * canvas.width,
    y: -20,
    r: 8 + Math.random() * 16,
    vy: 2 + Math.random() * 3,
  });
}

document.addEventListener("keydown", (e) => {
  keys[e.key] = true;
  if (!alive && e.key === " ") reset();
});
document.addEventListener("keyup", (e) => {
  keys[e.key] = false;
});

function reset() {
  shipX = canvas.width / 2;
  score = 0;
  alive = true;
  rocks.length = 0;
}

function loop() {
  ctx.fillStyle = "#0a0f14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (alive) {
    if (keys["ArrowLeft"] || keys["a"]) shipX -= 5;
    if (keys["ArrowRight"] || keys["d"]) shipX += 5;
    shipX = Math.max(20, Math.min(canvas.width - 20, shipX));

    if (Math.random() < 0.05) spawnRock();
    for (const rock of rocks) rock.y += rock.vy;

    while (rocks.length && rocks[0].y > canvas.height + 30) {
      rocks.shift();
      score += 1;
    }

    for (const rock of rocks) {
      const dx = rock.x - shipX;
      const dy = rock.y - (canvas.height - 40);
      if (Math.hypot(dx, dy) < rock.r + 14) alive = false;
    }
  }

  ctx.fillStyle = "#1a9fff";
  ctx.beginPath();
  ctx.moveTo(shipX, canvas.height - 55);
  ctx.lineTo(shipX - 14, canvas.height - 25);
  ctx.lineTo(shipX + 14, canvas.height - 25);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#8f98a0";
  for (const rock of rocks) {
    ctx.beginPath();
    ctx.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#c7d5e0";
  ctx.font = "16px sans-serif";
  ctx.fillText("Pontos: " + score, 12, 24);
  if (!alive) {
    ctx.fillStyle = "#ff6b6b";
    ctx.font = "22px sans-serif";
    ctx.fillText("Fim! Espaço para reiniciar", canvas.width / 2 - 140, canvas.height / 2);
  }

  requestAnimationFrame(loop);
}

reset();
loop();