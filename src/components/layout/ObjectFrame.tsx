import type { ReactNode } from "react";
import { motion } from "framer-motion";

export function ObjectFrame({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        transition: { duration: 0.4, delay: 0.2 },
      }}
      className="fixed inset-x-0 bottom-0 top-16 z-40 flex flex-col bg-background/95 backdrop-blur-md overflow-hidden"
    >
      {children}
    </motion.div>
  );
}
