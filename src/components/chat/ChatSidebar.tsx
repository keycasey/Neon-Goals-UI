import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ChatPanel } from './ChatPanel';
import { FloatingBackButton } from '@/components/ui/FloatingBackButton';
import { useViewStore } from '@/store/useViewStore';

interface ChatSidebarProps {
  mode: 'creation' | 'goal';
  goalId?: string;
  isMinimized: boolean;
  onToggleMinimize: () => void;
  onBackFromGoal: () => void;
  className?: string;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  mode,
  goalId,
  isMinimized,
  onToggleMinimize,
  onBackFromGoal,
  className
}) => {
  const activeCategory = useViewStore((state) => state.activeCategory);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [previousMode, setPreviousMode] = useState<'creation' | 'goal'>(mode);
  const [fabGlowPulse, setFabGlowPulse] = useState(false);
  const [fabPulseKey, setFabPulseKey] = useState(0); // Counter to force re-renders
  const hasMounted = React.useRef(false);
  const modeRef = React.useRef(mode);

  // Debug: Track component mounts
  useEffect(() => {
    console.log('[ChatSidebar] MOUNTED');
    return () => {
      console.log('[ChatSidebar] UNMOUNTED');
    };
  }, []);

  // Debug: Track prop changes
  useEffect(() => {
    console.log('[ChatSidebar] Props changed:', { mode, goalId, isMinimized });
  }, [mode, goalId, isMinimized]);

  // Trigger glow pulse on mount (when entering a view)
  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      console.log('[ChatSidebar] First mount - triggering FAB pulse');
      setFabGlowPulse(true);
      const timer = setTimeout(() => setFabGlowPulse(false), 2000);
      return () => clearTimeout(timer);
    }
  }, []);

  // Track mode changes for transitions
  useEffect(() => {
    console.log('[ChatSidebar] Mode effect running:', { mode, modeRef: modeRef.current });
    if (mode !== modeRef.current) {
      const oldMode = modeRef.current;
      modeRef.current = mode;
      setPreviousMode(mode);
      console.log('[ChatSidebar] Mode change DETECTED:', { from: oldMode, to: mode });

      // Trigger FAB glow pulse on any mode change (both entering and leaving goal view)
      setFabGlowPulse(true);
      setFabPulseKey(prev => prev + 1); // Increment to force re-render
      const timer = setTimeout(() => setFabGlowPulse(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [mode]);

  return (
    <>
      {/* Desktop Chat Panel - Fixed positioned */}
      <motion.aside
        style={{ transformOrigin: 'bottom right' }}
        initial={false}
        animate={{
          scale: isMinimized ? 0 : 1,
          opacity: isMinimized ? 0 : 1
        }}
        transition={{
          type: 'spring',
          stiffness: 260,
          damping: 20,
          mass: 0.8
        }}
        className={cn(
          "hidden 2xl:flex flex-col fixed top-16 bottom-0 right-0 w-[400px] overflow-hidden border-l border-border bg-card/30 p-4 z-50",
          isMinimized && mode !== 'goal' && "pointer-events-none",
          className
        )}
      >
        <ChatPanel
          key={goalId}
          mode={mode}
          goalId={goalId}
          activeCategory={activeCategory}
          className="h-full w-full"
          isMinimized={isMinimized}
          onToggleMinimize={onToggleMinimize}
          previousMode={previousMode}
        />
      </motion.aside>

      {/* Desktop Floating Chat Button */}
      <motion.button
        initial={false}
        animate={{
          opacity: isMinimized ? 1 : 0,
          scale: isMinimized ? (fabGlowPulse ? 1.2 : 1) : 0,
        }}
        transition={{
          opacity: { duration: 0.15 },
          scale: { duration: 0.2 }
        }}
        className={cn(
          "hidden 2xl:flex fixed bottom-6 right-6 z-[70] w-14 h-14 rounded-full",
          "items-center justify-center",
          "hover:scale-110 cursor-pointer transition-transform",
          "shadow-lg",
          !isMinimized && "pointer-events-none"
        )}
        onClick={onToggleMinimize}
        aria-label="Open chat"
      >
        <motion.div
          key={fabPulseKey}
          animate={fabGlowPulse ? {
            boxShadow: [
              '0 0 0 0 rgba(6, 182, 212, 0.7)',
              '0 0 0 8px rgba(6, 182, 212, 0.4)',
              '0 0 0 16px rgba(6, 182, 212, 0.1)',
              '0 0 0 0 rgba(6, 182, 212, 0)',
            ],
          } : {}}
          transition={{ duration: 1, ease: "easeOut" }}
          className="w-14 h-14 rounded-full bg-gradient-neon neon-glow-cyan flex items-center justify-center"
        >
          <MessageCircle className="w-6 h-6 text-primary-foreground" />
        </motion.div>
      </motion.button>

      {/* Mobile Floating Chat Button */}
      <motion.button
        initial={false}
        animate={{
          opacity: mobileOpen ? 0 : 1,
          scale: mobileOpen ? 0 : 1
        }}
        transition={{
          opacity: { duration: 0.15 },
          scale: { duration: 0.2 }
        }}
        className={cn(
          "2xl:hidden flex fixed bottom-6 right-6 z-[70] w-14 h-14 rounded-full",
          "bg-gradient-neon text-primary-foreground neon-glow-cyan",
          "items-center justify-center",
          "hover:scale-110 cursor-pointer transition-transform",
          "shadow-lg",
          mobileOpen && "pointer-events-none"
        )}
        onClick={() => setMobileOpen(true)}
        aria-label="Open chat"
      >
        <MessageCircle className="w-6 h-6" />
      </motion.button>

      {/* Keep goal navigation out of fullscreen chat, including its tap target. */}
      {!mobileOpen && <FloatingBackButton isVisible={mode === 'goal'} onClick={onBackFromGoal} />}

      {/* Mobile Chat Panel - Fullscreen */}
      <AnimatePresence initial={false}>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="2xl:hidden fixed inset-0 z-[70] flex flex-col bg-background"
          >
            <ChatPanel
              key={goalId}
              mode={mode}
              goalId={goalId}
              activeCategory={activeCategory}
              onClose={() => setMobileOpen(false)}
              className="flex-1 rounded-none"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
