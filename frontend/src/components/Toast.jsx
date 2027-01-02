import { useEffect } from "react";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconClose,
  IconInfo,
} from "./Icons";
import "./Toast.css";

const TONE_ICONS = {
  success: IconCheckCircle,
  warning: IconAlertTriangle,
  danger: IconAlertCircle,
  info: IconInfo,
};

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;

    const timer = setTimeout(() => {
      onDismiss?.();
    }, toast.duration ?? 5000);

    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const tone = toast.tone || "info";
  const Icon = TONE_ICONS[tone] || IconInfo;

  return (
    <div className="toast-container" aria-live="polite">
      <div
        className={`toast toast--${tone}`}
        role={tone === "danger" ? "alert" : "status"}
      >
        <Icon size={17} className="toast__icon" />
        <p className="toast__message">{toast.message}</p>
        <button
          type="button"
          className="toast__close"
          onClick={onDismiss}
          aria-label="Dismiss notification"
        >
          <IconClose size={15} />
        </button>
      </div>
    </div>
  );
}

export default Toast;
