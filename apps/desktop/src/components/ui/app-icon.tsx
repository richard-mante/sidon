import { HugeiconsIcon } from "@hugeicons/react";
import {
  Activity01Icon,
  Add01Icon,
  ArrowRight01Icon,
  Layers01Icon,
  Refresh01Icon,
  Shield01Icon,
  SparklesIcon,
  Tick01Icon
} from "@hugeicons/core-free-icons";

type AppIconName = "spark" | "plus" | "refresh" | "arrow" | "layers" | "activity" | "shield" | "check";

const icons = {
  spark: SparklesIcon,
  plus: Add01Icon,
  refresh: Refresh01Icon,
  arrow: ArrowRight01Icon,
  layers: Layers01Icon,
  activity: Activity01Icon,
  shield: Shield01Icon,
  check: Tick01Icon
};

export function AppIcon({ name }: { name: AppIconName }) {
  return <HugeiconsIcon icon={icons[name]} size={18} color="currentColor" strokeWidth={1.7} aria-hidden="true" />;
}
