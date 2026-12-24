"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Seasonal Christmas decorations: falling snow, header string lights, the
 * dressed-up header logo, and the hero crane placing a star on a brick tree.
 *
 * Everything switches itself on and off by date, so nothing needs removing in
 * January. To turn it off by hand, set CHRISTMAS_ENABLED to false.
 */
const CHRISTMAS_ENABLED = true;

/** Dec 1 to Jan 5, by the visitor's own clock. Repeats every year. */
function inSeason() {
  if (!CHRISTMAS_ENABLED) return false;
  const now = new Date();
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 5);
}

const noSubscribe = () => () => {};

/** False during SSR, so crawlers and the static HTML never see decorations. */
export function useSeason() {
  return useSyncExternalStore(noSubscribe, inSeason, () => false);
}

/* ---------- Visitor's snow on/off choice ---------- */

const SNOW_KEY = "correa_snow";
const snowListeners = new Set<() => void>();
let snowChoice: "on" | "off" | null = null;

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readSnow() {
  if (snowChoice === null) {
    try {
      snowChoice = window.localStorage.getItem(SNOW_KEY) === "off" ? "off" : "on";
    } catch {
      snowChoice = "on";
    }
  }
  return snowChoice === "on" && !reducedMotion();
}

function toggleSnow() {
  snowChoice = readSnow() ? "off" : "on";
  try {
    window.localStorage.setItem(SNOW_KEY, snowChoice);
  } catch {
    // Storage blocked: the choice lasts for this page view only.
  }
  snowListeners.forEach((listener) => listener());
}

function subscribeSnow(listener: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  snowListeners.add(listener);
  media.addEventListener("change", listener);
  return () => {
    snowListeners.delete(listener);
    media.removeEventListener("change", listener);
  };
}

function useSnow() {
  return useSyncExternalStore(subscribeSnow, readSnow, () => false);
}

/* ---------- Falling snow ---------- */

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number; alpha: number };

function makeFlake(width: number, height: number): Flake {
  const depth = Math.random();
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    r: 1.4 + depth * 3,
    speed: 22 + depth * 46,
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.45 + depth * 0.45,
  };
}

/** Soft white flake with a cool rim, so it shows on both white and dark sections. */
function makeSprite() {
  const size = 32;
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext("2d");
  if (ctx) {
    const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, "rgba(232,242,252,1)");
    glow.addColorStop(0.4, "rgba(214,230,246,1)");
    glow.addColorStop(0.68, "rgba(184,208,232,0.7)");
    glow.addColorStop(1, "rgba(184,208,232,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
  }
  return sprite;
}

function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const sprite = makeSprite();
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let last = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthChanged = canvas.clientWidth !== width;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Phones resize when the address bar hides; keep the same flakes then.
      if (widthChanged) {
        const count = width < 768 ? 40 : Math.min(130, Math.round(width / 12));
        flakes = Array.from({ length: count }, () => makeFlake(width, height));
      }
    };

    const draw = (time: number) => {
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0;
      last = time;
      ctx.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.phase += dt * 0.8;
        if (flake.y - flake.r * 2 > height) {
          flake.y = -flake.r * 2;
          flake.x = Math.random() * width;
        }
        const x = flake.x + Math.sin(flake.phase) * flake.sway;
        const d = flake.r * 2.6;
        ctx.globalAlpha = flake.alpha;
        ctx.drawImage(sprite, x - d / 2, flake.y - d / 2, d, d);
      }
      frame = window.requestAnimationFrame(draw);
    };

    const start = () => {
      window.cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) frame = window.requestAnimationFrame(draw);
    };

    resize();
    start();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  // z-45 keeps snow behind the header (50), call button (70) and menus (120).
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] h-full w-full" />;
}

export function Snowfall() {
  const season = useSeason();
  const snow = useSnow();
  return season && snow ? <SnowCanvas /> : null;
}

export function SnowToggle() {
  const season = useSeason();
  const snow = useSnow();
  // Visitors who ask for reduced motion never get snow, so no button either.
  if (!season || (!snow && reducedMotion())) return null;

  return (
    <button
      type="button"
      onClick={toggleSnow}
      aria-pressed={snow}
      aria-label="Snow effect"
      title={snow ? "Turn snow off" : "Turn snow on"}
      className={`flex h-11 w-11 items-center justify-center rounded-full border border-[#dbe3ee] bg-white shadow-lg transition hover:bg-[#eef3f8] ${snow ? "text-[#2f6f9f]" : "text-[#64748b]"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        {[0, 60, 120].map((angle) => (
          <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 2.5v19M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />
        ))}
        {snow ? null : <path d="M4 4l16 16" strokeWidth="2.4" />}
      </svg>
    </button>
  );
}

/* ---------- String lights under the header ---------- */

const BULBS = ["#d9443a", "#f2c66d", "#3f9a63"];

export function HeaderLights() {
  if (!useSeason()) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-full flex h-8 overflow-hidden">
      {Array.from({ length: 28 }, (_, i) => (
        <svg key={i} viewBox="0 0 96 32" className="h-8 w-24 shrink-0">
          <path d="M0 0Q48 22 96 0" fill="none" stroke="#6f8579" strokeWidth="1.5" />
          {[
            [16, 6.1],
            [48, 11],
            [80, 6.1],
          ].map(([x, y], j) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <rect x="-2" y="-1" width="4" height="4" rx="1" fill="#4d5f56" />
              <ellipse cy="8" rx="3.6" ry="5.4" fill={BULBS[j]} className="xmas-bulb" style={{ animationDelay: `${((i + j) % 3) * 0.7}s` }} />
            </g>
          ))}
        </svg>
      ))}
    </div>
  );
}

/* ---------- Header logo: Santa hat, lit windows, star on the A ---------- */

const WINDOWS = [
  [76, 88],
  [87, 88],
  [76, 106],
  [87, 106],
  [76, 124],
  [87, 124],
  [114, 114],
  [125, 114],
  [114, 131],
  [125, 131],
];

/** Drawn over /black.png in the logo's own 1000 x 170 pixel space. */
export function LogoChristmas() {
  if (!useSeason()) return null;

  return (
    <svg viewBox="0 0 1000 170" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
      {WINDOWS.map(([x, y], i) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="7" height="10" fill="#ffd76a" className="xmas-bulb" style={{ animationDelay: `${((i * 3) % 5) * 0.45}s` }} />
      ))}

      <path d="M944 66 963 101H925z" fill="#2f7a4f" />
      <path
        d="M944-14l8.5 18 19.7 2.5-14.500 13.600 3.700 19.500-17.400-9.600-17.400 9.600 3.700-19.500-14.500-13.600 19.700-2.500z"
        fill="#f2b632"
        className="xmas-bulb"
      />

      <g transform="translate(47 26) rotate(-30)">
        <g className="xmas-hat">
          <g className="xmas-hat-tip">
            <path d="M46-4C42-48 14-76-22-74-46-72-62-54-68-30-54-42-44-42-40-30-38-20-42-10-46-4z" fill="#d0342c" />
            <circle cx="-68" cy="-24" r="15" fill="#fff" stroke="#c3d3e2" strokeWidth="4" />
          </g>
          <rect x="-56" y="-14" width="112" height="28" rx="14" fill="#fff" stroke="#c3d3e2" strokeWidth="4" />
        </g>
      </g>
    </svg>
  );
}

/* ---------- Hero: a crane sets the star on a brick tree ---------- */

const ROWS = 10;
const BRICK_W = 26;
const BRICK_H = 18;
const TREE_X = 170;
const TREE_TOP = 236;

export function HeroChristmas() {
  if (!useSeason()) return null;

  return (
    <div className="pointer-events-none absolute bottom-0 right-14 z-10 hidden xl:block">
      <svg viewBox="0 0 420 460" className="h-[min(460px,62vh)] w-auto" role="img" aria-label="Merry Christmas from Correa General Contractors">
        <defs>
          <clipPath id="xmas-below-jib">
            <rect x="0" y="98" width="420" height="362" />
          </clipPath>
        </defs>

        <text x={TREE_X} y="44" textAnchor="middle" fill="#fff" fontSize="27" fontWeight="700" style={{ fontFamily: "var(--font-montserrat), Arial, sans-serif" }}>
          Merry Christmas
        </text>

        {/* Tower crane */}
        <g fill="none" stroke="#C2A57A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M340 460V98M360 460V98" />
          <path d={`M340 98${Array.from({ length: 18 }, (_, i) => `L${i % 2 ? 340 : 360} ${118 + i * 20}`).join("")}`} strokeWidth="1.3" />
          <path d="M30 98H412M30 98 44 84H340M340 98V84L350 54l10 30v14M350 54 120 84M350 54 408 98" />
          <path d={`M44 84${Array.from({ length: 20 }, (_, i) => `L${58 + i * 14} ${i % 2 ? 84 : 98}`).join("")}`} strokeWidth="1.3" />
          <path d="M388 98h20v22h-20z" fill="#C2A57A" />
        </g>

        {/* Brick tree */}
        <g stroke="#11181d" strokeWidth="2">
          {Array.from({ length: ROWS }, (_, row) =>
            Array.from({ length: row + 1 }, (_, i) => {
              const light = (row * 5 + i * 3) % 7 === 2;
              return (
                <rect
                  key={`${row}-${i}`}
                  x={TREE_X - ((row + 1) * BRICK_W) / 2 + i * BRICK_W}
                  y={TREE_TOP + row * BRICK_H}
                  width={BRICK_W}
                  height={BRICK_H}
                  rx="2"
                  fill={light ? BULBS[(row + i) % 2] : (row + i) % 2 ? "#2f7a4f" : "#3a8a5b"}
                  className={light ? "xmas-bulb" : undefined}
                  style={light ? { animationDelay: `${((row + i) % 4) * 0.5}s` } : undefined}
                />
              );
            }),
          )}
          <rect x={TREE_X - 20} y={TREE_TOP + ROWS * BRICK_H} width="40" height="46" fill="#86663A" />
        </g>

        {/* Hook and star, lowered onto the tree */}
        <g clipPath="url(#xmas-below-jib)">
          <g className="xmas-hoist">
            <path d={`M${TREE_X} -60V196`} stroke="#e8dcc8" strokeWidth="1.6" />
            <path
              d="M170 190l6.8 14.6 16 2-11.8 11 3 15.8-14-7.8-14 7.8 3-15.8-11.8-11 16-2z"
              fill="#f2c66d"
              stroke="#fff3d1"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
