import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/button";
import { cn } from "../../../lib/utils";
import "./kettlebellAnimations.css";

export const CANONICAL_ANIMATION_KEYS = [
  "two_hand_swing",
  "goblet_squat",
  "turkish_get_up",
  "kettlebell_clean",
  "overhead_press",
  "kettlebell_snatch",
  "kettlebell_row",
  "kettlebell_deadlift",
] as const;

export type CanonicalAnimationKey = (typeof CANONICAL_ANIMATION_KEYS)[number];

const ANIMATION_METADATA: Record<CanonicalAnimationKey, { label: string; phaseNote: string }> = {
  two_hand_swing: {
    label: "Two-Hand Kettlebell Swing form guide",
    phaseNote: "Hip hinge to chest-height float",
  },
  goblet_squat: {
    label: "Goblet Squat form guide",
    phaseNote: "Bell racked at chest, tall torso descent",
  },
  turkish_get_up: {
    label: "Turkish Get-Up form guide",
    phaseNote: "Vertical lockout tracked from floor to stand",
  },
  kettlebell_clean: {
    label: "Kettlebell Clean form guide",
    phaseNote: "Close vertical pull into front rack",
  },
  overhead_press: {
    label: "Kettlebell Overhead Press form guide",
    phaseNote: "Strict rack-to-overhead press path",
  },
  kettlebell_snatch: {
    label: "Kettlebell Snatch form guide",
    phaseNote: "Explosive hinge straight to overhead lockout",
  },
  kettlebell_row: {
    label: "Kettlebell Row form guide",
    phaseNote: "Hinged flat back, elbow pull to hip",
  },
  kettlebell_deadlift: {
    label: "Kettlebell Deadlift form guide",
    phaseNote: "Bell between arches, neutral spine stand",
  },
};

export function isCanonicalAnimationKey(
  value: string | null | undefined,
): value is CanonicalAnimationKey {
  if (!value) {
    return false;
  }
  return (CANONICAL_ANIMATION_KEYS as readonly string[]).includes(value);
}

function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReduced(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReduced(event.matches);
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
    return undefined;
  }, []);

  return prefersReduced;
}

function KettlebellGlyph({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <path
        d={`M ${cx - 5} ${cy - 7} A 5 5 0 0 1 ${cx + 5} ${cy - 7}`}
        fill="none"
        stroke="var(--kb-anim-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx={cx} cy={cy} r="7.5" fill="var(--kb-anim-accent)" />
    </g>
  );
}

function renderExerciseDiagram(animationKey: CanonicalAnimationKey) {
  switch (animationKey) {
    case "two_hand_swing":
      return (
        <>
          {/* Motion arc guide */}
          <path
            d="M 105 112 Q 148 100 156 64"
            fill="none"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {/* Legs */}
          <path
            d="M 96 86 L 86 128 M 102 86 L 114 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Torso & head */}
          <g className="kb-swing-torso">
            <line
              x1="99"
              y1="86"
              x2="104"
              y2="52"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <circle cx="106" cy="39" r="8" fill="var(--kb-anim-figure)" />
            {/* Arms + kettlebell */}
            <g className="kb-swing-arm">
              <line
                x1="104"
                y1="56"
                x2="148"
                y2="64"
                stroke="var(--kb-anim-figure)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <KettlebellGlyph cx={155} cy={66} />
            </g>
          </g>
        </>
      );

    case "goblet_squat":
      return (
        <>
          <line
            x1="110"
            y1="44"
            x2="110"
            y2="98"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.24"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {/* Feet anchored on floor */}
          <line
            x1="92"
            y1="128"
            x2="102"
            y2="128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="118"
            y1="128"
            x2="128"
            y2="128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g className="kb-squat-body">
            <circle cx="110" cy="34" r="8" fill="var(--kb-anim-figure)" />
            <line
              x1="110"
              y1="44"
              x2="110"
              y2="82"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M 110 82 L 96 104 L 97 124 M 110 82 L 124 104 L 123 124"
              fill="none"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 103 54 L 106 64 L 114 64 L 117 54"
              fill="none"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <KettlebellGlyph cx={110} cy={63} />
          </g>
        </>
      );

    case "turkish_get_up":
      return (
        <>
          <line
            x1="114"
            y1="26"
            x2="114"
            y2="126"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.24"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <g className="kb-tgu-body">
            <circle cx="96" cy="52" r="8" fill="var(--kb-anim-figure)" />
            <line
              x1="96"
              y1="62"
              x2="96"
              y2="96"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M 96 96 L 78 118 L 72 128 M 96 96 L 116 112 L 118 128"
              fill="none"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line
              x1="96"
              y1="68"
              x2="76"
              y2="88"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
          <g className="kb-tgu-bell">
            <line
              x1="108"
              y1="66"
              x2="114"
              y2="34"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <KettlebellGlyph cx={114} cy={28} />
          </g>
        </>
      );

    case "kettlebell_clean":
      return (
        <>
          <line
            x1="122"
            y1="54"
            x2="128"
            y2="108"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <circle cx="102" cy="34" r="8" fill="var(--kb-anim-figure)" />
          <line
            x1="102"
            y1="44"
            x2="102"
            y2="86"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M 102 86 L 94 128 M 102 86 L 114 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g className="kb-clean-bell">
            <path
              d="M 102 52 L 114 70 L 122 60"
              fill="none"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <KettlebellGlyph cx={124} cy={60} />
          </g>
        </>
      );

    case "overhead_press":
      return (
        <>
          <line
            x1="120"
            y1="22"
            x2="120"
            y2="68"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <circle cx="102" cy="42" r="8" fill="var(--kb-anim-figure)" />
          <line
            x1="102"
            y1="52"
            x2="102"
            y2="92"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M 102 92 L 94 128 M 102 92 L 112 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="102"
            y1="58"
            x2="86"
            y2="76"
            stroke="var(--kb-anim-figure)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <g className="kb-press-bell">
            <path
              d="M 104 58 L 118 52 L 120 34"
              fill="none"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <KettlebellGlyph cx={120} cy={28} />
          </g>
        </>
      );

    case "kettlebell_snatch":
      return (
        <>
          <path
            d="M 110 108 Q 132 70 120 26"
            fill="none"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <circle cx="100" cy="44" r="8" fill="var(--kb-anim-figure)" />
          <line
            x1="100"
            y1="54"
            x2="100"
            y2="92"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M 100 92 L 90 128 M 100 92 L 114 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g className="kb-snatch-bell">
            <line
              x1="104"
              y1="56"
              x2="118"
              y2="30"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <KettlebellGlyph cx={120} cy={26} />
          </g>
        </>
      );

    case "kettlebell_row":
      return (
        <>
          <line
            x1="126"
            y1="72"
            x2="126"
            y2="118"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          {/* Hinged flat-back stance */}
          <path
            d="M 92 86 L 80 128 M 96 86 L 116 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <line
            x1="94"
            y1="86"
            x2="132"
            y2="66"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="144" cy="60" r="8" fill="var(--kb-anim-figure)" />
          <g className="kb-row-arm">
            <line
              x1="126"
              y1="70"
              x2="126"
              y2="100"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <KettlebellGlyph cx={126} cy={104} />
          </g>
        </>
      );

    case "kettlebell_deadlift":
      return (
        <>
          <line
            x1="112"
            y1="84"
            x2="112"
            y2="124"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.28"
            strokeWidth="2"
            strokeDasharray="4 4"
          />
          <path
            d="M 102 88 L 94 128 M 112 88 L 122 128"
            stroke="var(--kb-anim-figure)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <g className="kb-deadlift-body">
            <line
              x1="107"
              y1="88"
              x2="110"
              y2="52"
              stroke="var(--kb-anim-figure)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <circle cx="111" cy="39" r="8" fill="var(--kb-anim-figure)" />
            <line
              x1="110"
              y1="58"
              x2="112"
              y2="92"
              stroke="var(--kb-anim-figure)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </g>
          <g className="kb-deadlift-bell">
            <KettlebellGlyph cx={112} cy={98} />
          </g>
        </>
      );
  }
}

export interface KettlebellExerciseAnimationProps {
  animationKey: string | null | undefined;
  exerciseName: string;
  formCues?: readonly string[];
  className?: string;
}

export function KettlebellExerciseAnimation({
  animationKey,
  exerciseName,
  formCues = [],
  className,
}: KettlebellExerciseAnimationProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isPaused, setIsPaused] = useState(false);

  if (!isCanonicalAnimationKey(animationKey)) {
    return null;
  }

  const metadata = ANIMATION_METADATA[animationKey];
  const effectivelyPaused = prefersReducedMotion || isPaused;

  return (
    <section
      aria-label={`Guided form for ${exerciseName}`}
      data-animation-key={animationKey}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Exercise Form Guide
          </span>
          <span className="text-xs text-muted-foreground">
            {prefersReducedMotion ? "Static form diagram (reduced motion)" : metadata.phaseNote}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 min-w-11"
          aria-pressed={isPaused}
          aria-label={
            isPaused ? `Play ${exerciseName} animation` : `Pause ${exerciseName} animation`
          }
          disabled={prefersReducedMotion}
          onClick={() => setIsPaused((prev) => !prev)}
        >
          {isPaused ? (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Play</span>
            </>
          ) : (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              <span>Pause</span>
            </>
          )}
        </Button>
      </div>

      <div
        data-testid="kettlebell-animation-stage"
        className={cn(
          "flex items-center justify-center rounded-lg border border-border/80 bg-card/80 px-3 py-2",
          effectivelyPaused && "kb-anim-paused",
        )}
      >
        <svg
          role="img"
          aria-label={metadata.label}
          viewBox="0 0 220 144"
          className="kb-anim-svg h-36 w-full max-w-[240px] text-foreground"
        >
          <title>{metadata.label}</title>
          {/* Floor baseline */}
          <line
            x1="28"
            y1="130"
            x2="192"
            y2="130"
            stroke="var(--kb-anim-guide)"
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {renderExerciseDiagram(animationKey)}
        </svg>
      </div>

      {formCues.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {formCues.map((cue) => (
            <li key={cue} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
              />
              <span>{cue}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
