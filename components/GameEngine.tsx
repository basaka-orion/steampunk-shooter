"use client";

import React, { useEffect, useRef, useState } from 'react';

// --- Types ---
interface Entity {
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
}

interface Player extends Entity {
  speed: number;
  fireRate: number;
  lastShot: number;
  maxHp: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isPlayer: boolean;
  power: number;
}

interface Enemy extends Entity {
  type: 'scout' | 'bomber' | 'boss';
  vx: number;
  vy: number;
  lastShot: number;
  maxHp: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export default function SteampunkShooter() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [score, setScore] = useState(0);
  const [pressure, setPressure] = useState(0);

  const gameRef = useRef({
    player: { x: 180, y: 500, width: 40, height: 40, hp: 100, maxHp: 100, speed: 5, fireRate: 150, lastShot: 0 },
    bullets: [] as Bullet[],
    enemies: [] as Enemy[],
    particles: [] as Particle[],
    keys: {} as Record<string, boolean>,
    frame: 0,
    shake: 0,
    backgroundOffset: 0,
  });

  const initGame = () => {
    gameRef.current = {
      player: { x: 180, y: 500, width: 40, height: 40, hp: 100, maxHp: 100, speed: 5, fireRate: 150, lastShot: 0 },
      bullets: [],
      enemies: [],
      particles: [],
      keys: {},
      frame: 0,
      shake: 0,
      backgroundOffset: 0,
    };
    setScore(0);
    setPressure(0);
    setGameState('playing');
  };

  useEffect(() => {
    if (gameState !== 'playing') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const handleKeyDown = (e: KeyboardEvent) => (gameRef.current.keys[e.key.toLowerCase()] = true);
    const handleKeyUp = (e: KeyboardEvent) => (gameRef.current.keys[e.key.toLowerCase()] = false);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const createExplosion = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        gameRef.current.particles.push({
          x, y,
          vx: (Math.random() - 0.5) * 8,
          vy: (Math.random() - 0.5) * 8,
          life: 1, maxLife: 1,
          color,
          size: Math.random() * 5 + 2
        });
      }
    };

    const loop = () => {
      const g = gameRef.current;
      g.frame++;
      g.backgroundOffset = (g.backgroundOffset + 1) % 100;

      // 1. Update Player
      const p = g.player;
      if (g.keys['arrowleft'] || g.keys['a']) p.x -= p.speed;
      if (g.keys['arrowright'] || g.keys['d']) p.x += p.speed;
      if (g.keys['arrowup'] || g.keys['w']) p.y -= p.speed;
      if (g.keys['arrowdown'] || g.keys['s']) p.y += p.speed;

      p.x = Math.max(0, Math.min(canvas.width - p.width, p.x));
      p.y = Math.max(0, Math.min(canvas.height - p.height, p.y));

      // Pressure mechanic
      setPressure(prev => Math.min(100, prev + 0.05));
      const isOverdrive = g.keys['shift'];
      const currentFireRate = isOverdrive && pressure > 20 ? p.fireRate / 2 : p.fireRate;
      
      if (isOverdrive && pressure > 0) {
        setPressure(prev => Math.max(0, prev - 0.5));
        g.shake = Math.max(g.shake, 2);
      }

      // 2. Shooting
      const now = Date.now();
      if ((g.keys[' '] || g.keys['z']) && now - p.lastShot > currentFireRate) {
        g.bullets.push({ x: p.x + p.width / 2, y: p.y, vx: 0, vy: -12, isPlayer: true, power: 1 });
        p.lastShot = now;
        // Steam effect
        createExplosion(p.x + p.width / 2, p.y + 10, 'rgba(200, 200, 200, 0.4)', 3);
      }

      // 3. Spawning
      if (g.frame % Math.max(20, 60 - Math.floor(score / 5000)) === 0) {
        const type = Math.random() > 0.8 ? 'bomber' : 'scout';
        g.enemies.push({
          x: Math.random() * (canvas.width - 40), y: -50,
          width: type === 'bomber' ? 50 : 35,
          height: type === 'bomber' ? 50 : 35,
          hp: type === 'bomber' ? 5 : 2,
          maxHp: type === 'bomber' ? 5 : 2,
          type,
          vx: (Math.random() - 0.5) * 3,
          vy: type === 'bomber' ? 1.5 : 3,
          lastShot: 0
        });
      }

      // 4. Update Bullets
      for (let i = g.bullets.length - 1; i >= 0; i--) {
        const b = g.bullets[i];
        b.x += b.vx;
        b.y += b.vy;
        if (b.y < -50 || b.y > canvas.height + 50) g.bullets.splice(i, 1);
      }

      // 5. Update Enemies
      for (let i = g.enemies.length - 1; i >= 0; i--) {
        const e = g.enemies[i];
        e.x += e.vx;
        e.y += e.vy;
        if (e.x < 0 || e.x > canvas.width - e.width) e.vx *= -1;

        // Player collision
        if (p.x < e.x + e.width && p.x + p.width > e.x && p.y < e.y + e.height && p.y + p.height > e.y) {
          p.hp -= 10;
          g.shake = 15;
          createExplosion(p.x + p.width / 2, p.y + p.height / 2, '#ff4500', 15);
          g.enemies.splice(i, 1);
          if (p.hp <= 0) setGameState('gameover');
          continue;
        }

        // Bullet collision
        for (let j = g.bullets.length - 1; j >= 0; j--) {
          const b = g.bullets[j];
          if (b.isPlayer && b.x > e.x && b.x < e.x + e.width && b.y > e.y && b.y < e.y + e.height) {
            e.hp -= b.power;
            g.bullets.splice(j, 1);
            g.shake = 3;
            if (e.hp <= 0) {
              setScore(s => s + (e.type === 'bomber' ? 500 : 100));
              createExplosion(e.x + e.width / 2, e.y + e.height / 2, '#d4a017', 20);
              g.enemies.splice(i, 1);
              break;
            }
          }
        }
        if (e.y > canvas.height + 50) g.enemies.splice(i, 1);
      }

      // 6. Particles
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const part = g.particles[i];
        part.x += part.vx;
        part.y += part.vy;
        part.life -= 0.02;
        if (part.life <= 0) g.particles.splice(i, 1);
      }

      // --- Rendering ---
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      if (g.shake > 0) {
        ctx.save();
        ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
        g.shake *= 0.9;
      }

      // Background: Moving Cogs & Pipes
      ctx.fillStyle = '#1a140f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      ctx.strokeStyle = '#2d241a';
      ctx.lineWidth = 2;
      for(let x=0; x<canvas.width; x+=50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }

      // Particles
      g.particles.forEach(part => {
        ctx.fillStyle = part.color;
        ctx.globalAlpha = part.life;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size * part.life, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1.0;

      // Bullets
      g.bullets.forEach(b => {
        const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + 15);
        grad.addColorStop(0, '#fff');
        grad.addColorStop(1, '#ffcc00');
        ctx.fillStyle = grad;
        ctx.fillRect(b.x - 2, b.y, 4, 20);
      });

      // Enemies
      g.enemies.forEach(e => {
        ctx.fillStyle = e.type === 'bomber' ? '#5d4037' : '#8d6e63';
        ctx.strokeStyle = '#d4a017';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(e.x, e.y, e.width, e.height, 5);
        ctx.fill();
        ctx.stroke();
        
        // HP Bar
        ctx.fillStyle = 'red';
        ctx.fillRect(e.x, e.y - 10, e.width, 4);
        ctx.fillStyle = 'lime';
        ctx.fillRect(e.x, e.y - 10, e.width * (e.hp / e.maxHp), 4);

        // Details: Rivets
        ctx.fillStyle = '#3e2723';
        ctx.beginPath();
        ctx.arc(e.x+5, e.y+5, 2, 0, Math.PI*2);
        ctx.arc(e.x+e.width-5, e.y+5, 2, 0, Math.PI*2);
        ctx.arc(e.x+5, e.y+e.height-5, 2, 0, Math.PI*2);
        ctx.arc(e.x+e.width-5, e.y+e.height-5, 2, 0, Math.PI*2);
        ctx.fill();
      });

      // Player
      const pGrad = ctx.createLinearGradient(p.x, p.y, p.x + p.width, p.y + p.height);
      pGrad.addColorStop(0, '#a1887f');
      pGrad.addColorStop(1, '#4e342e');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(p.x + p.width / 2, p.y);
      ctx.lineTo(p.x + p.width, p.y + p.height);
      ctx.lineTo(p.x, p.y + p.height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d4a017';
      ctx.stroke();

      if (g.shake > 0) ctx.restore();
      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState, pressure, score]);

  return (
    <div className="relative flex flex-col items-center justify-center min-h-screen bg-[#0c0a09] overflow-hidden font-serif text-[#d4a017] p-4">
      <div className="mb-6 text-center z-10">
        <h1 className="text-5xl font-black uppercase tracking-tighter mb-1 italic" style={{ textShadow: '4px 4px 0px #3e2723' }}>
          Iron Sky: Overdrive
        </h1>
        <div className="flex justify-between w-full max-w-[400px] text-lg font-mono bg-stone-900/50 p-2 rounded border border-amber-900/30">
          <div className="flex flex-col">
            <span className="text-stone-500 text-xs uppercase">Score</span>
            <span className="text-amber-400 font-bold">{score.toLocaleString()}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-stone-500 text-xs uppercase">Armor</span>
            <span className={gameRef.current.player.hp < 30 ? 'text-red-500 animate-pulse' : 'text-green-500'}>
              {gameRef.current.player.hp}%
            </span>
          </div>
        </div>
      </div>

      <div className="relative border-[12px] border-[#3e2723] rounded-sm shadow-[0_0_50px_rgba(0,0,0,0.8)] outline outline-2 outline-[#d4a017]">
        <canvas
          ref={canvasRef}
          width={400}
          height={600}
          className="max-w-full h-auto bg-black block"
        />

        {gameState === 'menu' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/90 backdrop-blur-md">
            <div className="p-10 border-4 border-double border-amber-700 bg-stone-900 text-center space-y-8 max-w-[80%] shadow-2xl">
              <div className="space-y-2">
                <h2 className="text-3xl font-bold border-b-2 border-amber-900 pb-2">READY FOR ENGAGEMENT</h2>
                <p className="text-sm text-stone-400 leading-relaxed font-mono">
                  [WASD] NAVIGATION<br/>
                  [SPACE] FIRE PRIMARY CANNON<br/>
                  [SHIFT] OVERDRIVE MODE (DOUBLE RATE)
                </p>
              </div>
              <button
                onClick={initGame}
                className="w-full py-4 bg-amber-800 hover:bg-amber-600 text-stone-100 transition-all border-b-4 border-amber-950 active:border-b-0 active:translate-y-1 uppercase font-black text-xl tracking-widest"
              >
                Launch Operation
              </button>
            </div>
          </div>
        )}

        {gameState === 'gameover' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/80 backdrop-blur-md">
            <div className="p-10 border-4 border-amber-600 bg-stone-900 text-center space-y-6">
              <h2 className="text-4xl font-black text-red-500">HULL BREACHED</h2>
              <p className="text-xl font-mono">FINAL SCORE: {score.toLocaleString()}</p>
              <button
                onClick={initGame}
                className="px-10 py-4 bg-stone-700 hover:bg-stone-600 text-white transition-all uppercase font-bold border-2 border-amber-600"
              >
                Reconstruct & Retry
              </button>
            </div>
          </div>
        )}

        {/* UI Overlays in Game */}
        {gameState === 'playing' && (
          <div className="absolute top-4 left-4 right-4 pointer-events-none">
            <div className="w-full bg-stone-800 h-2 border border-amber-900/50 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-amber-700 to-amber-400 transition-all duration-300" 
                style={{ width: `${pressure}%` }}
              />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[10px] uppercase font-bold text-amber-900">Steam Pressure</span>
              {pressure > 80 && <span className="text-[10px] uppercase font-bold text-red-500 animate-bounce">Warning: High Pressure</span>}
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 text-[10px] uppercase tracking-[0.2em] text-stone-600 font-bold">
        Automated Defense System v4.2 // Stable Build // 2024
      </div>
    </div>
  );
}
