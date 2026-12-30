import { useState, useEffect, useRef, useCallback } from "react";

// Types
type Direction = { x: number; y: number };
type Position = { x: number; y: number };
type GameState = "idle" | "playing" | "paused" | "gameover";
type Difficulty = "easy" | "normal" | "hard" | "insane";

// Constants
const GRID_SIZE = 20;
const DIFFICULTIES: Record<Difficulty, { speed: number; label: string; emoji: string }> = {
  easy: { speed: 150, label: "Easy", emoji: "🟢" },
  normal: { speed: 100, label: "Normal", emoji: "🟡" },
  hard: { speed: 65, label: "Hard", emoji: "🔴" },
  insane: { speed: 40, label: "Insane", emoji: "💀" },
};

function getHighScore(): number {
  try {
    return parseInt(localStorage.getItem("snakeHighScore") || "0", 10);
  } catch {
    return 0;
  }
}

function setHighScore(score: number) {
  try {
    localStorage.setItem("snakeHighScore", String(score));
  } catch {
    // ignore
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameLoopRef = useRef<number | null>(null);
  const snakeRef = useRef<Position[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const directionRef = useRef<Direction>({ x: 1, y: 0 });
  const nextDirectionRef = useRef<Direction>({ x: 1, y: 0 });
  const foodRef = useRef<Position>({ x: 15, y: 10 });
  const particlesRef = useRef<
    { x: number; y: number; vx: number; vy: number; life: number; color: string }[]
  >([]);
  const foodAnimRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const [gameState, setGameState] = useState<GameState>("idle");
  const [score, setScore] = useState(0);
  const [highScore, setHighScoreState] = useState(getHighScore);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [scorePulse, setScorePulse] = useState(false);
  const [isNewHigh, setIsNewHigh] = useState(false);

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const difficultyRef = useRef(difficulty);
  difficultyRef.current = difficulty;

  // Spawn food
  const spawnFood = useCallback(() => {
    const snake = snakeRef.current;
    let pos: Position;
    do {
      pos = {
        x: Math.floor(Math.random() * GRID_SIZE),
        y: Math.floor(Math.random() * GRID_SIZE),
      };
    } while (snake.some((seg) => seg.x === pos.x && seg.y === pos.y));
    foodRef.current = pos;
  }, []);

  // Create particles
  const createParticles = useCallback((gx: number, gy: number, cellSize: number) => {
    const cx = gx * cellSize + cellSize / 2;
    const cy = gy * cellSize + cellSize / 2;
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8;
      particlesRef.current.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * (2 + Math.random() * 2),
        vy: Math.sin(angle) * (2 + Math.random() * 2),
        life: 1,
        color: Math.random() > 0.5 ? "#f59e0b" : "#ef4444",
      });
    }
  }, []);

  // Draw functions
  const drawGrid = useCallback((ctx: CanvasRenderingContext2D, size: number) => {
    const cellSize = size / GRID_SIZE;
    ctx.strokeStyle = "rgba(51, 65, 85, 0.2)";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cellSize, 0);
      ctx.lineTo(i * cellSize, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cellSize);
      ctx.lineTo(size, i * cellSize);
      ctx.stroke();
    }
  }, []);

  const drawSnake = useCallback(
    (ctx: CanvasRenderingContext2D, cellSize: number) => {
      const snake = snakeRef.current;
      const dir = directionRef.current;

      snake.forEach((seg, i) => {
        const x = seg.x * cellSize;
        const y = seg.y * cellSize;
        const padding = 1;
        const radius = cellSize * 0.3;

        const progress = i / snake.length;
        const r = Math.round(16 + progress * 20);
        const g = Math.round(185 - progress * 80);
        const b = Math.round(129 - progress * 40);

        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

        if (i === 0) {
          ctx.shadowColor = "rgba(16, 185, 129, 0.5)";
          ctx.shadowBlur = 10;
        } else {
          ctx.shadowColor = "transparent";
          ctx.shadowBlur = 0;
        }

        const rx = x + padding;
        const ry = y + padding;
        const rw = cellSize - padding * 2;
        const rh = cellSize - padding * 2;

        ctx.beginPath();
        ctx.moveTo(rx + radius, ry);
        ctx.lineTo(rx + rw - radius, ry);
        ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + radius);
        ctx.lineTo(rx + rw, ry + rh - radius);
        ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - radius, ry + rh);
        ctx.lineTo(rx + radius, ry + rh);
        ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - radius);
        ctx.lineTo(rx, ry + radius);
        ctx.quadraticCurveTo(rx, ry, rx + radius, ry);
        ctx.closePath();
        ctx.fill();

        ctx.shadowBlur = 0;

        // Eyes on head
        if (i === 0) {
          const eyeSize = cellSize * 0.12;
          let ex1: number, ey1: number, ex2: number, ey2: number;

          if (dir.x === 1) {
            ex1 = x + cellSize * 0.65;
            ey1 = y + cellSize * 0.3;
            ex2 = x + cellSize * 0.65;
            ey2 = y + cellSize * 0.7;
          } else if (dir.x === -1) {
            ex1 = x + cellSize * 0.35;
            ey1 = y + cellSize * 0.3;
            ex2 = x + cellSize * 0.35;
            ey2 = y + cellSize * 0.7;
          } else if (dir.y === -1) {
            ex1 = x + cellSize * 0.3;
            ey1 = y + cellSize * 0.35;
            ex2 = x + cellSize * 0.7;
            ey2 = y + cellSize * 0.35;
          } else {
            ex1 = x + cellSize * 0.3;
            ey1 = y + cellSize * 0.65;
            ex2 = x + cellSize * 0.7;
            ey2 = y + cellSize * 0.65;
          }

          ctx.fillStyle = "#fff";
          ctx.beginPath();
          ctx.arc(ex1, ey1, eyeSize, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ex2, ey2, eyeSize, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#1e293b";
          ctx.beginPath();
          ctx.arc(ex1 + dir.x * 1.5, ey1 + dir.y * 1.5, eyeSize * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ex2 + dir.x * 1.5, ey2 + dir.y * 1.5, eyeSize * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    },
    []
  );

  const drawFood = useCallback((ctx: CanvasRenderingContext2D, cellSize: number) => {
    const food = foodRef.current;
    const x = food.x * cellSize + cellSize / 2;
    const y = food.y * cellSize + cellSize / 2;
    const baseRadius = cellSize * 0.35;
    const bounce = Math.sin(foodAnimRef.current) * 2;
    const radius = baseRadius + bounce;

    ctx.shadowColor = "rgba(239, 68, 68, 0.6)";
    ctx.shadowBlur = 15;

    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, "#fca5a5");
    gradient.addColorStop(0.5, "#ef4444");
    gradient.addColorStop(1, "#b91c1c");

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
    ctx.beginPath();
    ctx.arc(x - radius * 0.3, y - radius * 0.3, radius * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const drawParticles = useCallback((ctx: CanvasRenderingContext2D) => {
    const particles = particlesRef.current;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04;
      p.vx *= 0.95;
      p.vy *= 0.95;

      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, []);

  // Render frame
  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = canvas.width;
    const cellSize = size / GRID_SIZE;

    ctx.clearRect(0, 0, size, size);
    drawGrid(ctx, size);
    drawFood(ctx, cellSize);
    drawSnake(ctx, cellSize);
    drawParticles(ctx);

    foodAnimRef.current += 0.15;
  }, [drawGrid, drawFood, drawSnake, drawParticles]);

  // Game step
  const gameStep = useCallback(() => {
    if (gameStateRef.current !== "playing") return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const cellSize = canvas.width / GRID_SIZE;

    directionRef.current = { ...nextDirectionRef.current };
    const dir = directionRef.current;

    const snake = snakeRef.current;
    const head: Position = {
      x: snake[0].x + dir.x,
      y: snake[0].y + dir.y,
    };

    // Wall collision
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      handleGameOver();
      return;
    }

    // Self collision
    for (let i = 0; i < snake.length; i++) {
      if (snake[i].x === head.x && snake[i].y === head.y) {
        handleGameOver();
        return;
      }
    }

    snake.unshift(head);

    // Food collision
    if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
      setScore((prev) => {
        const newScore = prev + 10;
        setScorePulse(true);
        setTimeout(() => setScorePulse(false), 300);
        return newScore;
      });
      createParticles(foodRef.current.x, foodRef.current.y, cellSize);
      spawnFood();
    } else {
      snake.pop();
    }

    renderFrame();
  }, [spawnFood, createParticles, renderFrame]);

  const handleGameOver = useCallback(() => {
    setGameState("gameover");
    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
      gameLoopRef.current = null;
    }

    setScore((currentScore) => {
      const currentHigh = getHighScore();
      if (currentScore > currentHigh) {
        setHighScore(currentScore);
        setHighScoreState(currentScore);
        setIsNewHigh(true);
      } else {
        setIsNewHigh(false);
      }
      return currentScore;
    });
  }, []);

  // Start game
  const startGame = useCallback(() => {
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    directionRef.current = { x: 1, y: 0 };
    nextDirectionRef.current = { x: 1, y: 0 };
    particlesRef.current = [];
    foodAnimRef.current = 0;

    setScore(0);
    setIsNewHigh(false);
    setGameState("playing");
    spawnFood();

    if (gameLoopRef.current) clearInterval(gameLoopRef.current);
    const speed = DIFFICULTIES[difficultyRef.current].speed;
    gameLoopRef.current = window.setInterval(gameStep, speed);
  }, [spawnFood, gameStep]);

  // Toggle pause
  const togglePause = useCallback(() => {
    if (gameStateRef.current === "playing") {
      setGameState("paused");
    } else if (gameStateRef.current === "paused") {
      setGameState("playing");
    }
  }, []);

  // Change direction
  const changeDirection = useCallback((newDir: string) => {
    const dirMap: Record<string, Direction> = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 },
    };
    const d = dirMap[newDir];
    if (!d) return;
    const current = directionRef.current;
    if (d.x === -current.x && d.y === -current.y) return;
    nextDirectionRef.current = d;
  }, []);

  // Resize canvas
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const size = Math.floor(parent.getBoundingClientRect().width);
    canvas.width = size;
    canvas.height = size;
    renderFrame();
  }, [renderFrame]);

  // Effects
  useEffect(() => {
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [resizeCanvas]);

  // Game loop management
  useEffect(() => {
    if (gameState === "playing") {
      if (gameLoopRef.current) clearInterval(gameLoopRef.current);
      const speed = DIFFICULTIES[difficulty].speed;
      gameLoopRef.current = window.setInterval(gameStep, speed);
    } else {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
        gameLoopRef.current = null;
      }
    }
    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
        gameLoopRef.current = null;
      }
    };
  }, [gameState, difficulty, gameStep]);

  // Render loop for animations when paused or idle
  useEffect(() => {
    let animFrame: number;
    const animate = () => {
      if (gameState === "playing") {
        // Game step handles rendering
      } else {
        renderFrame();
      }
      animFrame = requestAnimationFrame(animate);
    };
    if (gameState !== "playing") {
      animFrame = requestAnimationFrame(animate);
    }
    return () => cancelAnimationFrame(animFrame);
  }, [gameState, renderFrame]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      switch (key) {
        case "arrowup":
        case "w":
          e.preventDefault();
          if (gameStateRef.current === "playing") changeDirection("up");
          break;
        case "arrowdown":
        case "s":
          e.preventDefault();
          if (gameStateRef.current === "playing") changeDirection("down");
          break;
        case "arrowleft":
        case "a":
          e.preventDefault();
          if (gameStateRef.current === "playing") changeDirection("left");
          break;
        case "arrowright":
        case "d":
          e.preventDefault();
          if (gameStateRef.current === "playing") changeDirection("right");
          break;
        case " ":
          e.preventDefault();
          if (gameStateRef.current === "playing" || gameStateRef.current === "paused") {
            togglePause();
          }
          break;
        case "r":
          startGame();
          break;
        case "enter":
          if (gameStateRef.current === "idle" || gameStateRef.current === "gameover") {
            startGame();
          }
          break;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [changeDirection, togglePause, startGame]);

  // Touch/swipe controls on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      const touch = e.touches[0];
      touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    };

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      if (!touchStartRef.current) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      const elapsed = Date.now() - touchStartRef.current.time;

      if (elapsed > 500) return;
      const minSwipe = 20;
      if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

      if (gameStateRef.current === "playing") {
        if (Math.abs(dx) > Math.abs(dy)) {
          changeDirection(dx > 0 ? "right" : "left");
        } else {
          changeDirection(dy > 0 ? "down" : "up");
        }
      }
      touchStartRef.current = null;
    };

    canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
    canvas.addEventListener("touchend", handleTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener("touchstart", handleTouchStart);
      canvas.removeEventListener("touchend", handleTouchEnd);
    };
  }, [changeDirection]);

  // Game over message
  const getGameOverMessage = () => {
    if (score === 0) return "Don't give up!";
    if (score >= 100) return "🔥 Amazing run!";
    if (score >= 50) return "👏 Great job!";
    const msgs = ["Nice try!", "Keep going!", "You can do better!", "Almost there!"];
    return msgs[Math.floor(Math.random() * msgs.length)];
  };

  return (
    <div className="min-h-screen bg-[#0f172a] text-[#f1f5f9] flex flex-col items-center justify-center p-4 select-none overflow-hidden">
      <div className="flex flex-col items-center gap-4 max-w-[500px] w-full">
        {/* Header */}
        <div className="text-center w-full">
          <h1 className="text-3xl sm:text-4xl font-extrabold bg-gradient-to-br from-emerald-400 to-amber-400 bg-clip-text text-transparent mb-1">
            🐍 Snake
          </h1>
          <p className="text-slate-400 text-sm">Eat food, grow longer, don't hit yourself!</p>
        </div>

        {/* Score Panel */}
        <div className="flex w-full gap-3">
          <div
            className={`flex-1 bg-[#1e293b] border border-[#334155] rounded-xl p-3 text-center transition-transform duration-200 ${
              scorePulse ? "scale-105 shadow-lg shadow-emerald-500/20" : ""
            }`}
          >
            <div className="text-[0.7rem] uppercase tracking-widest text-slate-400 mb-1">
              Score
            </div>
            <div className="text-2xl font-bold text-emerald-400">{score}</div>
          </div>
          <div className="flex-1 bg-[#1e293b] border border-[#334155] rounded-xl p-3 text-center">
            <div className="text-[0.7rem] uppercase tracking-widest text-slate-400 mb-1">
              Best
            </div>
            <div className="text-2xl font-bold text-amber-400">{highScore}</div>
          </div>
        </div>

        {/* Controls Bar */}
        <div className="flex w-full gap-2 items-center">
          <div className="flex-1 relative">
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="w-full px-3 py-2.5 bg-[#1e293b] border border-[#334155] rounded-xl text-sm text-white cursor-pointer appearance-none pr-8 focus:outline-none focus:border-emerald-500 transition-colors"
            >
              <option value="easy">🟢 Easy</option>
              <option value="normal">🟡 Normal</option>
              <option value="hard">🔴 Hard</option>
              <option value="insane">💀 Insane</option>
            </select>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
              ▾
            </span>
          </div>
          <button
            onClick={togglePause}
            className="px-3 py-2.5 bg-[#1e293b] border border-[#334155] rounded-xl text-sm text-white hover:bg-[#334155] transition-all active:scale-95 flex items-center gap-1.5"
            title="Pause (Space)"
          >
            <span>{gameState === "paused" ? "▶" : "⏸"}</span>
            <span className="hidden sm:inline">
              {gameState === "paused" ? "Resume" : "Pause"}
            </span>
          </button>
          <button
            onClick={startGame}
            className="px-3 py-2.5 bg-emerald-600 border border-emerald-700 rounded-xl text-sm text-white hover:bg-emerald-700 transition-all active:scale-95 flex items-center gap-1.5"
            title="Restart (R)"
          >
            ↻ <span className="hidden sm:inline">Restart</span>
          </button>
        </div>

        {/* Game Board */}
        <div
          className={`relative w-full aspect-square rounded-2xl overflow-hidden border-2 transition-colors duration-300 ${
            gameState === "playing"
              ? "border-emerald-500 shadow-[0_0_30px_rgba(16,185,129,0.15)]"
              : "border-[#334155]"
          }`}
          style={{
            background: "#0f172a",
            boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5), inset 0 0 60px rgba(0,0,0,0.3)",
          }}
        >
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* Pause Indicator */}
          {gameState === "paused" && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm z-10">
              <div className="text-center">
                <div className="text-5xl mb-3 animate-pulse">⏸️</div>
                <p className="text-slate-300 text-lg font-medium">Paused</p>
                <p className="text-slate-500 text-sm mt-1">Press Space to resume</p>
              </div>
            </div>
          )}

          {/* Start Overlay */}
          {gameState === "idle" && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/85 backdrop-blur-sm z-10">
              <div className="text-center p-8">
                <h2 className="text-2xl font-bold mb-2">🐍 Ready to Play?</h2>
                <p className="text-slate-400 text-sm mb-6">
                  Use arrow keys, WASD, or swipe to control the snake
                </p>
                <button
                  onClick={startGame}
                  className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 rounded-xl text-white font-semibold text-lg transition-all hover:scale-105 active:scale-95 shadow-lg shadow-emerald-600/30"
                >
                  ▶ Start Game
                </button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {gameState === "gameover" && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900/85 backdrop-blur-sm z-10">
              <div className="text-center p-8">
                <h2 className="text-2xl font-bold mb-2">💀 Game Over</h2>
                <div className="text-5xl font-extrabold text-emerald-400 my-3">{score}</div>
                <p className="text-slate-400 text-sm mb-2">{getGameOverMessage()}</p>
                {isNewHigh && (
                  <p className="text-amber-400 font-semibold text-sm animate-pulse mb-3">
                    🏆 New High Score!
                  </p>
                )}
                <button
                  onClick={startGame}
                  className="mt-4 px-8 py-3 bg-emerald-600 hover:bg-emerald-700 rounded-xl text-white font-semibold text-lg transition-all hover:scale-105 active:scale-95 shadow-lg shadow-emerald-600/30"
                >
                  ↻ Play Again
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Touch Controls */}
        <div className="sm:hidden w-full max-w-[200px] mx-auto mt-2">
          <div className="grid grid-cols-3 gap-2 justify-items-center">
            <div />
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                changeDirection("up");
              }}
              className="w-14 h-14 rounded-xl bg-[#1e293b] border border-[#334155] text-white text-xl flex items-center justify-center active:bg-emerald-600 active:scale-90 transition-all"
            >
              ▲
            </button>
            <div />
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                changeDirection("left");
              }}
              className="w-14 h-14 rounded-xl bg-[#1e293b] border border-[#334155] text-white text-xl flex items-center justify-center active:bg-emerald-600 active:scale-90 transition-all"
            >
              ◀
            </button>
            <div />
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                changeDirection("right");
              }}
              className="w-14 h-14 rounded-xl bg-[#1e293b] border border-[#334155] text-white text-xl flex items-center justify-center active:bg-emerald-600 active:scale-90 transition-all"
            >
              ▶
            </button>
            <div />
            <button
              onTouchStart={(e) => {
                e.preventDefault();
                changeDirection("down");
              }}
              className="w-14 h-14 rounded-xl bg-[#1e293b] border border-[#334155] text-white text-xl flex items-center justify-center active:bg-emerald-600 active:scale-90 transition-all"
            >
              ▼
            </button>
            <div />
          </div>
        </div>

        {/* Footer Hint */}
        <div className="text-slate-500 text-xs text-center hidden sm:block">
          <kbd className="bg-[#1e293b] border border-[#334155] rounded px-1.5 py-0.5 text-[0.65rem]">
            ↑↓←→
          </kbd>{" "}
          or{" "}
          <kbd className="bg-[#1e293b] border border-[#334155] rounded px-1.5 py-0.5 text-[0.65rem]">
            WASD
          </kbd>{" "}
          to move ·{" "}
          <kbd className="bg-[#1e293b] border border-[#334155] rounded px-1.5 py-0.5 text-[0.65rem]">
            Space
          </kbd>{" "}
          to pause ·{" "}
          <kbd className="bg-[#1e293b] border border-[#334155] rounded px-1.5 py-0.5 text-[0.65rem]">
            R
          </kbd>{" "}
          to restart
        </div>
      </div>
    </div>
  );
}
