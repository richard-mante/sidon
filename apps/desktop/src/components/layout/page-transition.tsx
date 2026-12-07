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
        transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
