"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { demoFor, demoShapes, demoViewBox, LOOP_SECONDS, phase, type ExerciseDemo, type Shape, type Tone } from "@/lib/domain/exercise-demos";

const TONES: Record<Tone, string> = {
  body: "#ececec", bodyFar: "#7d7d7d", gear: "#555555", floor: "#333333", accent: "#c5a76d", bg: "#151515", band: "#9a7b43",
};

function ShapeEl({ s }: { s: Shape }) {
  const c = TONES[s.tone];
  if (s.type === "line") return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={s.width} strokeLinecap="round" />;
  if (s.type === "circle") return s.fill ? <circle cx={s.cx} cy={s.cy} r={s.r} fill={c} /> : <circle cx={s.cx} cy={s.cy} r={s.r} fill="none" stroke={c} strokeWidth={s.width ?? 2} />;
  if (s.type === "rect") return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={3} fill={c} />;
  return s.fill ? <path d={s.d} fill={c} /> : <path d={s.d} fill="none" stroke={c} strokeWidth={s.width} strokeLinecap="round" />;
}

/** The animated figure. Pauses when off screen; holds still for people who prefer reduced motion. */
export function DemoFigure({ demo, className }: { demo: ExerciseDemo; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [t, setT] = useState(demo.motion === "static" ? 0 : 1);
  const viewBox = useMemo(() => demoViewBox(demo), [demo]);

  useEffect(() => {
    if (demo.motion === "static") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    let visible = true, raf = 0;
    const started = performance.now();
    const seconds = LOOP_SECONDS[demo.motion ?? "hold"];
    const tick = (now: number) => {
      if (visible) setT(phase(demo, (now - started) / 1000 / seconds));
      raf = requestAnimationFrame(tick);
    };
    const io = el && "IntersectionObserver" in window ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
    if (io && el) io.observe(el);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [demo]);

  const shapes = demoShapes(demo, t);
  return (
    <svg ref={ref} viewBox={viewBox} className={className} role="img" aria-hidden="true" data-testid="exercise-demo-figure">
      {shapes.map((s, i) => <ShapeEl key={i} s={s} />)}
    </svg>
  );
}

/**
 * Thumbnail that opens "how to" for an exercise: the animated demo, form cues, the mentor's own
 * instructions and their demo video link. Renders nothing when there's nothing to show.
 */
export function ExerciseHowTo({ name, instructions, videoUrl, size = "md" }: { name: string; instructions?: string | null; videoUrl?: string | null; size?: "sm" | "md" }) {
  const demo = demoFor(name);
  if (!demo && !instructions && !videoUrl) return null;
  const box = size === "sm" ? "size-10" : "size-14";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" aria-label={`How to do ${name}`} data-testid="exercise-howto"
          className={`${box} shrink-0 overflow-hidden rounded-lg border border-line bg-surface transition-colors hover:border-gold/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/30`}>
          {demo ? <DemoFigure demo={demo} className="size-full" /> : <span className="text-[0.6rem] text-muted">How&nbsp;to</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>{demo ? "Follow the gold arrow: that's the direction you push or pull." : "How to do it"}</DialogDescription>
        {demo && <div className="mt-3 rounded-xl border border-line bg-surface p-2"><DemoFigure demo={demo} className="mx-auto aspect-square w-full max-w-72" /></div>}
        {demo && (
          <ul className="mt-4 space-y-1.5 text-sm" data-testid="exercise-cues">
            {demo.cues.map((c) => <li key={c} className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold" aria-hidden />{c}</li>)}
          </ul>
        )}
        {instructions && <p className="mt-4 whitespace-pre-line text-sm text-muted">{instructions}</p>}
        {videoUrl && (
          <a href={videoUrl} target="_blank" rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-gold/40 px-3 py-2 text-sm text-gold hover:bg-gold-soft">
            Watch demo video <ExternalLink className="size-3.5" />
          </a>
        )}
        <p className="mt-4 text-[0.7rem] text-subtle">Move within a pain-free range. Stop and tell your mentor if something hurts.</p>
      </DialogContent>
    </Dialog>
  );
}
