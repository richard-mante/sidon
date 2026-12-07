import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

type PageTransitionProps = {
  routeKey: string;
  children: ReactNode;
};

export function PageTransition({ routeKey, children }: PageTransitionProps) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={routeKey}
        initial={reduceMotion ? false : { opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        {...(reduceMotion ? {} : { exit: { opacity: 0, y: -3 } })}
        transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] as const }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
