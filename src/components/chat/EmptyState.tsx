import { motion } from 'motion/react';
import React, { useMemo } from 'react';
import { getGreetingByHour } from '../../config/models';

interface EmptyStateProps {
  reducedMotion: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ reducedMotion }) => {
  const greeting = useMemo(() => getGreetingByHour(), []);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 text-center select-none">
      <motion.h1
        initial={reducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reducedMotion ? 0.01 : 0.48, ease: [0.16, 1, 0.3, 1] }}
        className="font-display text-[clamp(2rem,5.2vw,3.1rem)] font-medium tracking-[-0.025em] text-ink [text-wrap:balance]"
      >
        {greeting}
      </motion.h1>
    </div>
  );
};
