import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { cx } from "./ui";

/** Short messages at the bottom of the screen, used by the shop and the dashboard. */
interface Toast {
  message: string;
  bad?: boolean;
  action?: { label: string; to: string };
}

const ToastContext = createContext<(toast: Toast) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(Toast & { key: number }) | null>(null);
  const counter = useRef(0);
  const show = useCallback((next: Toast) => setToast({ ...next, key: (counter.current += 1) }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 6000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6">
        {toast && (
          <div key={toast.key} className={cx("pop-in pointer-events-auto flex max-w-md items-center gap-4 rounded-control py-3 pr-4 pl-5 text-white", toast.bad ? "bg-danger" : "bg-ink")}>
            <span>{toast.message}</span>
            {toast.action && <Link to={toast.action.to} onClick={() => setToast(null)} className="shrink-0 font-semibold text-millet-400 underline underline-offset-4">{toast.action.label}</Link>}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
