import { useEffect, useRef, useState } from 'react';

export const BACK_EXIT_WINDOW_MS = 2200;

export type BackDecision = 'close-overlay' | 'exit-canvas' | 'show-exit-toast' | 'allow-exit';

export interface BackDecisionInput {
  hasActiveOverlay: boolean;
  isInCanvas: boolean;
  now: number;
  lastBackTimestamp: number;
  exitWindowMs?: number;
}

export function evaluateBackAction({
  hasActiveOverlay,
  isInCanvas,
  now,
  lastBackTimestamp,
  exitWindowMs = BACK_EXIT_WINDOW_MS,
}: BackDecisionInput): BackDecision {
  if (hasActiveOverlay) {
    return 'close-overlay';
  }
  if (isInCanvas) {
    return 'exit-canvas';
  }
  if (lastBackTimestamp > 0 && now - lastBackTimestamp < exitWindowMs) {
    return 'allow-exit';
  }
  return 'show-exit-toast';
}

interface RegisteredDismissHandler {
  id: string;
  priority: number;
  order: number;
  dismiss: () => void;
}

const activeDismissRegistry = new Map<string, RegisteredDismissHandler>();
let registrationSeq = 0;

export function getTopRegisteredDismissHandler(): RegisteredDismissHandler | null {
  let top: RegisteredDismissHandler | null = null;
  for (const entry of activeDismissRegistry.values()) {
    if (
      !top ||
      entry.priority > top.priority ||
      (entry.priority === top.priority && entry.order > top.order)
    ) {
      top = entry;
    }
  }
  return top;
}

/**
 * Registers a dismissible drawer, modal, popover, or menu with the global
 * Single-Sentinel Android back stack while `isOpen` is true.
 * Uses a live ref for `onDismiss` so closing via UI buttons never desyncs history.
 */
export function useBackDismiss(
  isOpen: boolean,
  onDismiss: () => void,
  priority = 50,
  idPrefix = 'tayf-overlay',
): void {
  const idRef = useRef<string>('');
  if (!idRef.current) {
    registrationSeq += 1;
    idRef.current = `${idPrefix}_${registrationSeq}`;
  }
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const id = idRef.current;
    if (!isOpen) {
      activeDismissRegistry.delete(id);
      return;
    }
    registrationSeq += 1;
    activeDismissRegistry.set(id, {
      id,
      priority,
      order: registrationSeq,
      dismiss: () => onDismissRef.current(),
    });
    return () => {
      activeDismissRegistry.delete(id);
    };
  }, [isOpen, priority]);
}

export interface UseAndroidBackGuardOptions {
  isInCanvas: boolean;
  onExitCanvas: () => void;
  exitWindowMs?: number;
}

function armGuardSentinel(): void {
  if (typeof window === 'undefined' || typeof window.history === 'undefined') return;
  if (!window.history.state?.tayfGuard) {
    window.history.pushState({ tayfGuard: true }, '');
  }
}

export function useAndroidBackGuard({
  isInCanvas,
  onExitCanvas,
  exitWindowMs = BACK_EXIT_WINDOW_MS,
}: UseAndroidBackGuardOptions): { showExitToast: boolean } {
  const [showExitToast, setShowExitToast] = useState(false);

  const stateRef = useRef({
    isInCanvas,
    onExitCanvas,
    exitWindowMs,
  });
  stateRef.current = {
    isInCanvas,
    onExitCanvas,
    exitWindowMs,
  };

  const lastBackTimestampRef = useRef(0);
  const allowingExitRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    armGuardSentinel();

    const onFirstInteraction = () => {
      if (!allowingExitRef.current) {
        armGuardSentinel();
      }
    };

    const clearExitToast = () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setShowExitToast(false);
    };

    const onPopState = () => {
      if (allowingExitRef.current) {
        return;
      }

      const topOverlay = getTopRegisteredDismissHandler();
      const { isInCanvas: inCanvas, onExitCanvas: exitCanvas, exitWindowMs: winMs } =
        stateRef.current;
      const now = Date.now();

      const decision = evaluateBackAction({
        hasActiveOverlay: topOverlay !== null,
        isInCanvas: inCanvas,
        now,
        lastBackTimestamp: lastBackTimestampRef.current,
        exitWindowMs: winMs,
      });

      if (decision === 'close-overlay' && topOverlay) {
        lastBackTimestampRef.current = 0;
        clearExitToast();
        topOverlay.dismiss();
        window.history.pushState({ tayfGuard: true }, '');
        return;
      }

      if (decision === 'exit-canvas') {
        lastBackTimestampRef.current = 0;
        clearExitToast();
        exitCanvas();
        window.history.pushState({ tayfGuard: true }, '');
        return;
      }

      if (decision === 'show-exit-toast') {
        lastBackTimestampRef.current = now;
        window.history.pushState({ tayfGuard: true }, '');
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        setShowExitToast(true);
        toastTimerRef.current = window.setTimeout(() => {
          setShowExitToast(false);
          toastTimerRef.current = null;
        }, winMs);
        return;
      }

      // Priority 3 second swipe within exit window: allow app to exit cleanly
      clearExitToast();
      allowingExitRef.current = true;
      window.history.back();
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('touchstart', onFirstInteraction, { passive: true });
    window.addEventListener('popstate', onPopState);

    return () => {
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('touchstart', onFirstInteraction);
      window.removeEventListener('popstate', onPopState);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  return { showExitToast };
}
