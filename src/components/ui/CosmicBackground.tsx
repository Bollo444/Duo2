import { useEffect, useRef } from "react";
import { useFxQuality, type FxQuality } from "@/hooks/useFxQuality";

// Star-density multiplier per quality tier (applied on top of the area-based count).
const STAR_FACTOR: Record<FxQuality, number> = { low: 0.35, medium: 0.7, high: 1 };

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  speed: number;
}

/**
 * CosmicBackground - fixed full-screen 3D visual layer
 *
 * Renders a canvas starfield with real depth (parallax via z-axis and pointer
 * drift), animated aurora orbs, and a film-grain overlay. Sits at z-0 behind
 * all app content. Respects prefers-reduced-motion and caps DPR for perf.
 */
export function CosmicBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const quality = useFxQuality();

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, quality === "low" ? 1.25 : 2);

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let raf = 0;
    let mx = 0; // -1..1 pointer x
    let my = 0; // -1..1 pointer y
    const start = performance.now();

    const resize = () => {
      width = wrap.clientWidth || window.innerWidth;
      height = wrap.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(240, Math.floor((width * height) / 8000) * STAR_FACTOR[quality]);
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        z: 0.15 + Math.random() * 0.85,
        size: 0.4 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.2,
      }));
    };

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, width, height);
      const driftX = mx * 22;
      const driftY = my * 14;

      for (const s of stars) {
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        const x = s.x + driftX * s.z;
        const y = s.y + driftY * s.z;
        const size = s.size * (0.55 + s.z * 0.9);
        // Depth-tinted palette: violet far, rose near, gold accents
        const hue = s.z > 0.7 ? 350 : s.z > 0.4 ? 265 : 240;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${hue} 90% 72% / ${(0.18 + s.z * 0.6) * twinkle})`;
        if (s.z > 0.7) {
          ctx.shadowColor = "hsla(350 90% 65% / 0.9)";
          ctx.shadowBlur = 8;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      if (!reduced) raf = requestAnimationFrame(draw);
    };

    const onPointerMove = (e: PointerEvent) => {
      mx = (e.clientX / window.innerWidth) * 2 - 1;
      my = (e.clientY / window.innerHeight) * 2 - 1;
    };

    resize();
    if (reduced) {
      draw(performance.now());
    } else {
      raf = requestAnimationFrame(draw);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, [quality]);

  return (
    <div
      ref={wrapRef}
      aria-hidden
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      {/* Aurora orbs (single faint orb at low quality, full set otherwise) */}
      {quality !== "low" && (
        <div
          className="aurora-orb absolute -top-[18%] -left-[12%] h-[60vh] w-[55vw] rounded-full"
          style={{
            background: "radial-gradient(circle, hsl(265 84% 65% / 0.4), transparent 70%)",
            animationDelay: "0s",
          }}
        />
      )}
      {quality !== "low" && (
        <div
          className="aurora-orb absolute top-[22%] -right-[14%] h-[65vh] w-[52vw] rounded-full"
          style={{
            background: "radial-gradient(circle, hsl(350 89% 60% / 0.35), transparent 70%)",
            animationDelay: "-8s",
          }}
        />
      )}
      {quality !== "low" && (
        <div
          className="aurora-orb absolute -bottom-[22%] left-[18%] h-[55vh] w-[58vw] rounded-full"
          style={{
            background: "radial-gradient(circle, hsl(240 70% 60% / 0.3), transparent 70%)",
            animationDelay: "-16s",
          }}
        />
      )}
      {quality !== "low" && (
        <div
          className="aurora-orb absolute top-[6%] left-[38%] h-[32vh] w-[30vw] rounded-full"
          style={{
            background: "radial-gradient(circle, hsl(45 90% 60% / 0.14), transparent 70%)",
            animationDelay: "-4s",
          }}
        />
      )}

      {/* Starfield */}
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* Film grain (dropped at low quality) */}
      {quality !== "low" && <div className="grain-overlay absolute inset-0" />}
    </div>
  );
}
