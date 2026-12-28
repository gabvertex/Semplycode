"use client";

import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, AlertCircle } from "lucide-react";

type ToastTone = "success" | "error";

export function useToast() {
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = "success") => {
    setToast({ message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  return { toast, showToast };
}

export default function Toast({ toast }: { toast: { message: string; tone: ToastTone } | null }) {
  const isError = toast?.tone === "error";
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-page shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
        >
          {isError ? (
            <AlertCircle size={15} className="text-red-400 dark:text-red-600" />
          ) : (
            <Check size={15} className="text-emerald-400 dark:text-emerald-700" />
          )}
          {toast.message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
