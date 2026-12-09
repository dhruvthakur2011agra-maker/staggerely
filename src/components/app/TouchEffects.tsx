import { useEffect } from "react";

/** Presentation-only feedback; never intercepts a control's action. */
export function TouchEffects() {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const overlays = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    function show(target: EventTarget | null, x?: number, y?: number) {
      if (reducedMotion.matches || !(target instanceof Element)) return;
      const control = target.closest<HTMLElement>("button, a[href], [role='button'], [role='tab'], [role='switch']");
      if (!control || control.matches(":disabled, [aria-disabled='true']")) return;
      const bounds = control.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const overlay = document.createElement("div");
      overlay.className = "touch-feedback";
      overlay.setAttribute("aria-hidden", "true");
      // Only measured geometry is inline; all visual roles live in design tokens.
      overlay.style.left = `${bounds.left}px`;
      overlay.style.top = `${bounds.top}px`;
      overlay.style.width = `${bounds.width}px`;
      overlay.style.height = `${bounds.height}px`;
      overlay.style.borderRadius = getComputedStyle(control).borderRadius;
      const ripple = document.createElement("span");
      ripple.className = "touch-ripple";
      const diameter = Math.hypot(bounds.width, bounds.height) * 2;
      ripple.style.width = `${diameter}px`;
      ripple.style.height = `${diameter}px`;
      ripple.style.left = `${(x ?? bounds.left + bounds.width / 2) - bounds.left}px`;
      ripple.style.top = `${(y ?? bounds.top + bounds.height / 2) - bounds.top}px`;
      overlay.append(ripple);
      document.body.append(overlay);
      overlays.set(overlay, setTimeout(() => {
        overlay.remove();
        overlays.delete(overlay);
      }, 700));
    }

    function pointer(event: PointerEvent) {
      if (event.button !== 0) return;
      show(event.target, event.clientX, event.clientY);
    }
    function keyboard(event: KeyboardEvent) {
      if (!event.repeat && (event.key === "Enter" || event.key === " ")) show(event.target);
    }
    document.addEventListener("pointerdown", pointer, { capture: true, passive: true });
    document.addEventListener("keydown", keyboard, true);
    return () => {
      document.removeEventListener("pointerdown", pointer, true);
      document.removeEventListener("keydown", keyboard, true);
      overlays.forEach((timer, overlay) => { clearTimeout(timer); overlay.remove(); });
    };
  }, []);
  return null;
}