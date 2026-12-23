import { Moon, Sun } from "lucide-react";

import { effectiveEffects, useUi, type Effects } from "../../store/ui";
import { useTheme, type Mode } from "../../theme/store";
import { SegmentedRow } from "./SegmentedRow";

const MODES = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
] as const satisfies readonly { id: Mode; label: string; icon: unknown }[];

const MOTION = [
  { id: "off", label: "Off" },
  { id: "on", label: "On" },
] as const;

const EFFECT_OPTIONS = [
  { id: "off", label: "Off" },
  { id: "reduced", label: "Reduced" },
  { id: "full", label: "Full" },
] as const satisfies readonly { id: Effects; label: string }[];

/**
 * Light or dark, how much moves, and reduce motion. devdeck has two themes for now (Default and Default
 * light); making your own is off (theme/store.ts, CUSTOM_THEMES).
 */
export function Appearance() {
  const mode = useTheme((s) => s.mode);
  const setMode = useTheme((s) => s.setMode);
  const reduceMotion = useUi((s) => s.reduceMotion);
  const setReduceMotion = useUi((s) => s.setReduceMotion);
  const effects = useUi((s) => effectiveEffects(s.effects));
  const setEffects = useUi((s) => s.setEffects);

  return (
    <div className="flex flex-col gap-4">
      <SegmentedRow title="Mode" description="Light or dark page." options={MODES} value={mode === "system" ? "dark" : mode} onChange={setMode} />
      <SegmentedRow
        title="Effects"
        description="Motion and decoration: the orb, the launch intro, glow. Off draws the plain art instead."
        options={EFFECT_OPTIONS}
        value={effects}
        onChange={setEffects}
      />
      <SegmentedRow
        title="Reduce motion"
        description="Stops spinners and live pulses from animating, and turns movement into a cut."
        options={MOTION}
        value={reduceMotion ? "on" : "off"}
        onChange={(v) => setReduceMotion(v === "on")}
      />
    </div>
  );
}
