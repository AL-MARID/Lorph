export interface TimelineRect {
  top: number;
  bottom: number;
  height: number;
}

/**
 * Pure geometry calculator for ResearchTimeline live auto-follow.
 * Computes exact target scrollTop inside `container` using viewport-relative rects
 * (immune to nested offsetParent bugs that caused el.offsetTop - container.offsetTop <= 0).
 */
export function computeTimelineAutoFollowTop(params: {
  containerRect: TimelineRect;
  targetRect: TimelineRect;
  currentScrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  padding?: number;
}): number {
  const {
    containerRect,
    targetRect,
    currentScrollTop,
    clientHeight,
    scrollHeight,
    padding = 18,
  } = params;

  const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
  if (maxScrollTop === 0) return 0;

  const targetTopInContent = targetRect.top - containerRect.top + currentScrollTop;
  const targetBottomInContent = targetRect.bottom - containerRect.top + currentScrollTop;

  // If the active stage fits comfortably within the viewport height, anchor its top cleanly
  if (targetRect.height <= clientHeight - padding * 2) {
    // Only move down if target bottom goes below viewport or top is above viewport
    if (targetTopInContent < currentScrollTop + padding) {
      return Math.max(0, Math.min(maxScrollTop, targetTopInContent - padding));
    }
    if (targetBottomInContent > currentScrollTop + clientHeight - padding) {
      return Math.max(
        0,
        Math.min(maxScrollTop, targetBottomInContent - clientHeight + padding)
      );
    }
    return currentScrollTop;
  }

  // Tall expanding stage (e.g. reading 40 pages or multiple queries): keep its live bottom edge visible
  const desiredTop = Math.max(
    targetTopInContent - padding,
    targetBottomInContent - clientHeight + padding
  );
  return Math.max(0, Math.min(maxScrollTop, desiredTop));
}

/**
 * Pure guard for detecting genuine upward user scrolling inside scroll events.
 * Prevents layout collapse (e.g., ThinkingBlock or ResearchTimeline step closing),
 * subpixel/DPR scroll-anchoring jitter, and async post-write scroll events from
 * falsely pausing auto-follow mid-response or mid-research.
 */
export function shouldPauseAutoFollowOnScroll(params: {
  currentTop: number;
  lastTop: number;
  scrollHeight: number;
  prevScrollHeight: number;
  lastProgrammaticScrollHeight?: number;
  distFromBottom: number;
  isProgrammaticLock: boolean;
  bottomThreshold?: number;
  minUpwardDelta?: number;
}): boolean {
  const {
    currentTop,
    lastTop,
    scrollHeight,
    prevScrollHeight,
    lastProgrammaticScrollHeight = 0,
    distFromBottom,
    isProgrammaticLock,
    bottomThreshold = 24,
    minUpwardDelta = 8,
  } = params;

  if (isProgrammaticLock) return false;
  if (distFromBottom <= bottomThreshold) return false;
  if (prevScrollHeight > 0 && scrollHeight < prevScrollHeight - 1) return false;
  if (lastProgrammaticScrollHeight > 0 && scrollHeight < lastProgrammaticScrollHeight - 4) return false;

  return currentTop < lastTop - minUpwardDelta;
}

