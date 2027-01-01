import { useEffect, useRef } from "react";
import type { CameraSettings } from "@/lib/types";
import { buildCssFilter, cn } from "@/lib/utils";

const W = 1600;
const H = 900;

const BOKEH = [
  { x: 170, y: 150, r: 110, hue: 138, a: 0.15, s: 0.22 },
  { x: 370, y: 90, r: 60, hue: 95, a: 0.12, s: 0.35 },
  { x: 1190, y: 140, r: 140, hue: 156, a: 0.1, s: 0.18 },
  { x: 1400, y: 340, r: 80, hue: 120, a: 0.12, s: 0.26 },
  { x: 120, y: 430, r: 90, hue: 160, a: 0.09, s: 0.3 },
  { x: 520, y: 220, r: 42, hue: 100, a: 0.14, s: 0.42 },
  { x: 1040, y: 110, r: 54, hue: 132, a: 0.12, s: 0.24 },
  { x: 1500, y: 600, r: 100, hue: 140, a: 0.08, s: 0.2 },
];

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBracket(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-right
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w - len, y + h);
  // Bottom-left
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();
}

function draw(ctx: CanvasRenderingContext2D, time: number) {
  const t = time;
  ctx.clearRect(0, 0, W, H);

  // Base backdrop
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b1711");
  bg.addColorStop(0.48, "#07100c");
  bg.addColorStop(1, "#030605");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Drifting aurora light
  const auroraA = ctx.createRadialGradient(360 + Math.sin(t * 0.22) * 70, 200 + Math.cos(t * 0.18) * 40, 0, 360, 200, 640);
  auroraA.addColorStop(0, "rgba(78, 230, 130, 0.24)");
  auroraA.addColorStop(0.45, "rgba(34, 140, 84, 0.08)");
  auroraA.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = auroraA;
  ctx.fillRect(0, 0, W, H);

  const auroraB = ctx.createRadialGradient(1340, 430 + Math.sin(t * 0.25) * 50, 0, 1340, 430, 560);
  auroraB.addColorStop(0, "rgba(64, 214, 190, 0.16)");
  auroraB.addColorStop(0.55, "rgba(30, 100, 84, 0.05)");
  auroraB.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = auroraB;
  ctx.fillRect(0, 0, W, H);

  // Bokeh orbs
  ctx.save();
  for (const b of BOKEH) {
    const dx = Math.sin(t * b.s + b.x) * 26;
    const dy = Math.cos(t * b.s * 0.8 + b.y) * 18;
    const g = ctx.createRadialGradient(b.x + dx, b.y + dy, 0, b.x + dx, b.y + dy, b.r);
    g.addColorStop(0, `hsla(${b.hue}, 78%, 62%, ${b.a})`);
    g.addColorStop(0.65, `hsla(${b.hue}, 78%, 55%, ${b.a * 0.32})`);
    g.addColorStop(1, `hsla(${b.hue}, 78%, 50%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x + dx, b.y + dy, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle perspective grid on floor
  ctx.save();
  const floorY = 640;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
  floorGrad.addColorStop(0, "rgba(110,242,138,0)");
  floorGrad.addColorStop(1, "rgba(110,242,138,0.055)");
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, W, H - floorY);
  ctx.strokeStyle = "rgba(180, 255, 200, 0.07)";
  ctx.lineWidth = 1.2;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 70, floorY);
    ctx.lineTo(W / 2 + i * 220, H + 80);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const p = i / 5;
    const y = floorY + Math.pow(p, 1.9) * (H - floorY + 40);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // Vertical light pillars for depth
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const x = 150 + i * 380 + Math.sin(t * 0.12 + i) * 8;
    const g = ctx.createLinearGradient(0, 60, 0, 650);
    g.addColorStop(0, "rgba(110, 242, 138, 0)");
    g.addColorStop(0.35, "rgba(110, 242, 138, 0.055)");
    g.addColorStop(1, "rgba(110, 242, 138, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, 40, 2, 640);
  }
  ctx.restore();

  // Soft ground shadow under subject
  const shadow = ctx.createRadialGradient(960, 790, 10, 960, 790, 330);
  shadow.addColorStop(0, "rgba(0,0,0,0.55)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(960, 790, 330, 70, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stylised presenter silhouette
  ctx.save();
  const breathe = Math.sin(t * 0.9) * 5;
  const headX = 940;
  const headY = 330 + breathe * 0.3;
  const bodyGrad = ctx.createLinearGradient(560, 420, 1300, 900);
  bodyGrad.addColorStop(0, "#1c2a21");
  bodyGrad.addColorStop(0.45, "#111a14");
  bodyGrad.addColorStop(1, "#070b08");

  // Shoulders / torso
  ctx.beginPath();
  ctx.moveTo(560, H + 10);
  ctx.bezierCurveTo(580, 720 + breathe, 690, 650 + breathe, 812, 610 + breathe);
  ctx.bezierCurveTo(860, 590 + breathe, 900, 540 + breathe, 910, 468 + breathe);
  ctx.lineTo(1000, 468 + breathe);
  ctx.bezierCurveTo(1012, 540 + breathe, 1052, 588 + breathe, 1120, 612 + breathe);
  ctx.bezierCurveTo(1240, 652 + breathe, 1320, 726 + breathe, 1344, H + 10);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Rim light on right shoulder / torso edge
  const rim = ctx.createLinearGradient(1000, 470, 1344, 900);
  rim.addColorStop(0, "rgba(150, 255, 180, 0.55)");
  rim.addColorStop(0.5, "rgba(110, 242, 138, 0.16)");
  rim.addColorStop(1, "rgba(110, 242, 138, 0)");
  ctx.strokeStyle = rim;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(1002, 476 + breathe);
  ctx.bezierCurveTo(1014, 544 + breathe, 1056, 590 + breathe, 1122, 614 + breathe);
  ctx.bezierCurveTo(1240, 654 + breathe, 1320, 728 + breathe, 1344, H);
  ctx.stroke();

  // Left rim (faint)
  ctx.strokeStyle = "rgba(110, 242, 138, 0.2)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(908, 480 + breathe);
  ctx.bezierCurveTo(898, 542 + breathe, 860, 590 + breathe, 812, 612 + breathe);
  ctx.bezierCurveTo(716, 650 + breathe, 632, 712 + breathe, 610, 800);
  ctx.stroke();

  // Neck
  const neckGrad = ctx.createLinearGradient(930, 430, 990, 520);
  neckGrad.addColorStop(0, "#22332a");
  neckGrad.addColorStop(1, "#0d1510");
  ctx.fillStyle = neckGrad;
  roundedRect(ctx, 922, 414 + breathe, 76, 110, 30);
  ctx.fill();

  // Head
  const headGrad = ctx.createRadialGradient(headX + 34, headY - 36, 10, headX, headY, 148);
  headGrad.addColorStop(0, "#2f4438");
  headGrad.addColorStop(0.52, "#1a2921");
  headGrad.addColorStop(1, "#0a110d");
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 98, 124, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head rim light
  const headRim = ctx.createLinearGradient(headX + 20, headY - 120, headX + 110, headY + 110);
  headRim.addColorStop(0, "rgba(190, 255, 205, 0.75)");
  headRim.addColorStop(0.5, "rgba(110, 242, 138, 0.35)");
  headRim.addColorStop(1, "rgba(110, 242, 138, 0)");
  ctx.strokeStyle = headRim;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(headX, headY, 97, 123, 0, -Math.PI * 0.44, Math.PI * 0.38);
  ctx.stroke();

  // Soft inner shadow on left face
  const faceShade = ctx.createLinearGradient(headX - 100, headY, headX + 20, headY);
  faceShade.addColorStop(0, "rgba(0,0,0,0.35)");
  faceShade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = faceShade;
  ctx.beginPath();
  ctx.ellipse(headX, headY, 96, 122, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Desk / laptop foreground edge
  ctx.save();
  const deskGrad = ctx.createLinearGradient(0, 770, 0, 810);
  deskGrad.addColorStop(0, "rgba(16, 28, 21, 0.0)");
  deskGrad.addColorStop(0.3, "rgba(12, 21, 16, 0.96)");
  deskGrad.addColorStop(1, "rgba(5, 9, 7, 1)");
  ctx.fillStyle = deskGrad;
  ctx.beginPath();
  ctx.moveTo(0, 792);
  ctx.lineTo(560, 772);
  ctx.lineTo(1130, 774);
  ctx.lineTo(W, 796);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Laptop silhouette left of subject
  ctx.fillStyle = "#070c09";
  ctx.beginPath();
  ctx.moveTo(360, 778);
  ctx.lineTo(392, 640);
  ctx.lineTo(684, 640);
  ctx.lineTo(710, 778);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(110,242,138,0.2)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Screen light
  const screen = ctx.createLinearGradient(392, 650, 684, 770);
  screen.addColorStop(0, "rgba(110, 242, 138, 0.22)");
  screen.addColorStop(1, "rgba(48, 160, 110, 0.04)");
  ctx.fillStyle = screen;
  ctx.beginPath();
  ctx.moveTo(410, 766);
  ctx.lineTo(430, 664);
  ctx.lineTo(652, 664);
  ctx.lineTo(672, 766);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Signal waveform strip bottom-left
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.translate(64, 838);
  const bars = 54;
  for (let i = 0; i < bars; i++) {
    const phase = t * 2.4 + i * 0.55;
    const amp = (0.28 + 0.72 * Math.abs(Math.sin(phase) * Math.cos(phase * 0.37 + i * 0.2))) * 46;
    const x = i * 11;
    const g = ctx.createLinearGradient(0, 0, 0, -amp);
    g.addColorStop(0, "rgba(110, 242, 138, 0.28)");
    g.addColorStop(1, "rgba(184, 243, 90, 0.9)");
    ctx.fillStyle = g;
    roundedRect(ctx, x, -amp, 5, amp, 3);
    ctx.fill();
  }
  ctx.restore();

  // Tracking brackets around subject (with gentle tracking sway)
  const sway = Math.sin(t * 0.6) * 8;
  const bx = 760 + sway;
  const by = 176;
  const bw = 390;
  const bh = 630;
  drawBracket(ctx, bx, by, bw, bh, 46, "rgba(110, 242, 138, 0.86)");
  // Center reticle
  ctx.strokeStyle = "rgba(184, 243, 90, 0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx + bw / 2 - 16, by + 44);
  ctx.lineTo(bx + bw / 2 + 16, by + 44);
  ctx.moveTo(bx + bw / 2, by + 28);
  ctx.lineTo(bx + bw / 2, by + 60);
  ctx.stroke();
  // Slow horizontal scan sweep
  ctx.save();
  const scanY = ((t * 80) % (H + 240)) - 120;
  const scan = ctx.createLinearGradient(0, scanY - 80, 0, scanY + 80);
  scan.addColorStop(0, "rgba(110, 242, 138, 0)");
  scan.addColorStop(0.5, "rgba(140, 255, 170, 0.065)");
  scan.addColorStop(1, "rgba(110, 242, 138, 0)");
  ctx.fillStyle = scan;
  ctx.fillRect(0, scanY - 80, W, 160);
  ctx.strokeStyle = "rgba(190, 255, 205, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, scanY);
  ctx.lineTo(W, scanY);
  ctx.stroke();
  ctx.restore();

  // Vignette
  const vignette = ctx.createRadialGradient(W / 2, H / 2, 280, W / 2, H / 2, 980);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(0.7, "rgba(0,0,0,0.18)");
  vignette.addColorStop(1, "rgba(0,0,0,0.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

interface DemoFeedProps {
  settings: CameraSettings;
  className?: string;
}

export function DemoFeed({ settings, className }: DemoFeedProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(settings.paused);

  useEffect(() => {
    pausedRef.current = settings.paused;
  }, [settings.paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let clock = 23.4;
    let lastDraw = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) clock += dt;
      if (now - lastDraw < 30 && !pausedRef.current) return;
      lastDraw = now;
      draw(ctx, clock);
    };
    draw(ctx, clock);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const filterCss = buildCssFilter(settings);

  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-[#030605]", className)}>
      <canvas
        ref={canvasRef}
        data-demo-canvas="true"
        width={W}
        height={H}
        className="h-full w-full object-cover transition-[filter,transform] duration-300"
        style={{
          filter: filterCss,
          transform: `scale(${settings.mirror ? -settings.zoom : settings.zoom}, ${settings.zoom})`,
        }}
      />
    </div>
  );
}
