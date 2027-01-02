import "./MetricCard.css";

function MetricCard({ label, value, unit, hint, tone = "default" }) {
  return (
    <div className={`metric-card metric-card--${tone}`}>
      <span className="metric-card__label">{label}</span>
      <strong className="metric-card__value tabular-nums">
        {value}
        {unit && <span className="metric-card__unit">{unit}</span>}
      </strong>
      {hint && <span className="metric-card__hint">{hint}</span>}
    </div>
  );
}

export default MetricCard;
