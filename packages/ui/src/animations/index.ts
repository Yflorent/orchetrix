import type { Variants, Transition } from "framer-motion";

export const pageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.2, ease: "easeOut" } satisfies Transition,
};

export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.15, ease: "easeOut" } satisfies Transition,
};

export const slideUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 16 },
  transition: { duration: 0.2, ease: "easeOut" } satisfies Transition,
};

export const cardHover = {
  whileHover: { scale: 1.02, boxShadow: "0 4px 12px rgba(0,0,0,0.1)" },
  whileTap: { scale: 0.98 },
  transition: {
    type: "spring",
    stiffness: 400,
    damping: 25,
  } satisfies Transition,
};

export const listStagger: {
  container: Variants;
  item: Variants;
} = {
  container: {
    hidden: {},
    visible: { transition: { staggerChildren: 0.05 } },
  },
  item: {
    hidden: { opacity: 0, x: -8 },
    visible: { opacity: 1, x: 0 },
  },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1 },
};

export const pulseIndicator = {
  animate: {
    scale: [1, 1.2, 1],
    opacity: [1, 0.7, 1],
  },
  transition: {
    duration: 2,
    repeat: Infinity,
  } satisfies Transition,
};

export const microBounce = {
  whileTap: { scale: 0.95 },
  transition: {
    type: "spring",
    stiffness: 500,
    damping: 30,
  } satisfies Transition,
};

export const reducedMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.01 } satisfies Transition,
};
