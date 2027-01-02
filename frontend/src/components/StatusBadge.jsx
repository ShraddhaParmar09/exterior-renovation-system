import { getStatusTone } from "../utils/formatters";
import "./StatusBadge.css";

function StatusBadge({ label, tone, dot = false, className = "" }) {
  const resolvedTone = tone || getStatusTone(label);
  const classes = [
    "status-badge",
    `status-badge--${resolvedTone}`,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes}>
      {dot && <span className="status-badge__dot" aria-hidden="true" />}
      {label}
    </span>
  );
}

export default StatusBadge;
