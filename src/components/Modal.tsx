import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "../lib/i18n";

export function Modal({
  title,
  headerActions,
  onClose,
  children,
  wide,
  className,
}: {
  title: string;
  headerActions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);

  // Move focus into the dialog, isolate the background, and lock page scroll.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const backdrop = backdropRef.current;
    const siblings = backdrop?.parentElement
      ? [...backdrop.parentElement.children].filter((element) => element !== backdrop)
      : [];
    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    for (const element of siblings) (element as HTMLElement).inert = true;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      for (const element of siblings) (element as HTMLElement).inert = false;
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      // Return focus to whatever opened the dialog. When the opener was the page
      // itself — keyboard play, or a pointer click that left focus on <body> —
      // there is nothing to return to, so park focus on the board instead of
      // dropping it on <body> and losing the player's place.
      if (previous && previous !== document.body && previous.isConnected) {
        previous.focus();
        return;
      }
      document.querySelector<HTMLElement>(".board")?.focus();
    };
  }, []);

  const trapFocus = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!dialogRef.current || e.defaultPrevented) return;
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    // WebKit leaves focus on the dialog rather than its inner scroll area.
    // Keep the native keys of sliders, videos and other fields intact.
    if (e.key !== "Tab") {
      const target = e.target as Element;
      if (e.altKey || e.ctrlKey || e.metaKey || target.closest("input, textarea, select, video, [contenteditable]")) return;
      const body = dialogRef.current.querySelector<HTMLElement>(".modal-body");
      if (!body || body.scrollHeight <= body.clientHeight) return;
      const page = Math.max(48, body.clientHeight - 32);
      const deltas: Record<string, number> = { ArrowUp: -40, ArrowDown: 40, PageUp: -page, PageDown: page,
        Home: -body.scrollHeight, End: body.scrollHeight };
      if (Object.hasOwn(deltas, e.key)) {
        e.preventDefault();
        body.scrollTop += deltas[e.key];
      }
      return;
    }
    const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), video[controls], summary, [tabindex]:not([tabindex="-1"])',
    )).filter(item => !item.closest("[inert]") && (item.matches("summary") || !item.closest("details:not([open])")));
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div ref={backdropRef} className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className={`modal ${wide ? "modal-wide" : ""} ${className ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={trapFocus}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          {headerActions}
          <button type="button" className="btn opt-close" onClick={onClose} aria-label={t("关闭")}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden>
              <path d="m4 4 8 8M4 12l8-8" />
            </svg>
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
