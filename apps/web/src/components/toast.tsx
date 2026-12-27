import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

type Toast = { id: number; text: string; isError: boolean };
type Notify = (text: string, isError?: boolean) => void;

const NotifyContext = createContext<Notify>(() => {});
const ToastContext = createContext<Toast | null>(null);

export const useToast = () => useContext(NotifyContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback<Notify>((text, isError = false) => setToast({ id: Date.now(), text, isError }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.isError ? 8_000 : 4_000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <NotifyContext value={notify}>
      <ToastContext value={toast}>{children}</ToastContext>
    </NotifyContext>
  );
}

/** Place inside a positioned element, so messages never cover the header. */
export function ToastArea() {
  const toast = useContext(ToastContext);
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 top-3 z-50 flex justify-center px-4">
      {toast && (
        <p className={`rounded-md px-4 py-2.5 text-sm font-medium text-white shadow-lg ${toast.isError ? 'bg-blocked' : 'bg-petrol'}`}>
          {toast.text}
        </p>
      )}
    </div>
  );
}
