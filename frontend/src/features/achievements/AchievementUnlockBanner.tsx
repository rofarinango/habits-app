import { Sparkles, Trophy, X } from "lucide-react";
import type { Achievement } from "../../api/client";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";

export interface AchievementUnlockBannerProps {
  achievements: Achievement[];
  onDismiss?: () => void;
  onViewAchievements?: () => void;
}

export function AchievementUnlockBanner({
  achievements,
  onDismiss,
  onViewAchievements,
}: AchievementUnlockBannerProps) {
  if (achievements.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Achievement Unlocked"
      className="flex flex-col gap-3 rounded-2xl border border-success/40 bg-success-soft p-4 text-foreground shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <p className="text-sm font-bold text-success">
            {achievements.length === 1
              ? "Achievement Unlocked!"
              : `${achievements.length} Achievements Unlocked!`}
          </p>
        </div>
        {onDismiss ? (
          <Button
            variant="outline"
            size="sm"
            aria-label="Dismiss achievement notification"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Dismiss</span>
          </Button>
        ) : null}
      </div>

      <ul className="flex flex-col gap-2">
        {achievements.map((item) => (
          <li
            key={item.key}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/20 bg-card/80 px-3 py-2 text-sm"
          >
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <div className="flex flex-col">
                <span className="font-semibold text-foreground">{item.title}</span>
                <span className="text-xs text-muted-foreground">{item.description}</span>
              </div>
            </div>
            <Badge variant="success">{item.category}</Badge>
          </li>
        ))}
      </ul>

      {onViewAchievements ? (
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={onViewAchievements}>
            <Trophy className="h-4 w-4" aria-hidden="true" />
            <span>Open Achievements</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
