import { WORKFLOW_STEPS } from "../utils/formatters";
import { BrandMark, IconCheck, IconHome } from "./Icons";
import StatusBadge from "./StatusBadge";
import "./AppShell.css";

function AppShell({
  activeScreen,
  uploadedProject,
  backendStatus,
  backendMessage,
  reachableSteps,
  onGoHome,
  onSelectStep,
  children,
}) {
  const isWorkflow = activeScreen !== "dashboard";
  const currentStepIndex = WORKFLOW_STEPS.findIndex(
    (step) => step.id === activeScreen
  );

  const connectionLabel =
    backendStatus === "connected"
      ? "API Online"
      : backendStatus === "offline"
        ? "API Offline"
        : "Connecting...";

  const connectionTone =
    backendStatus === "connected"
      ? "success"
      : backendStatus === "offline"
        ? "danger"
        : "neutral";

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="app-topbar__inner">
          <div className="app-topbar__left">
            <button
              type="button"
              className="app-brand"
              onClick={onGoHome}
              title="Return to Dashboard"
            >
              <span className="app-brand__mark">
                <BrandMark size={18} />
              </span>
              <span className="app-brand__text">
                Exterior Renovation Studio
              </span>
            </button>

            {isWorkflow && uploadedProject?.project_name && (
              <div className="app-project-crumb">
                <span className="app-project-crumb__sep" aria-hidden="true">
                  /
                </span>
                <span className="app-project-crumb__name">
                  {uploadedProject.project_name}
                </span>
                {uploadedProject.status && (
                  <StatusBadge
                    label={uploadedProject.status}
                    className="app-project-crumb__badge"
                  />
                )}
              </div>
            )}
          </div>

          <div className="app-topbar__right">
            {isWorkflow && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onGoHome}
              >
                <IconHome size={14} />
                <span>Projects</span>
              </button>
            )}

            <span
              className={`app-connection-pill app-connection-pill--${connectionTone}`}
              title={backendMessage || connectionLabel}
            >
              <span className="app-connection-dot" aria-hidden="true" />
              <span className="app-connection-label">{connectionLabel}</span>
            </span>
          </div>
        </div>
      </header>

      {isWorkflow && (
        <nav className="app-stepper" aria-label="Renovation workflow">
          <ol className="app-stepper__list">
            {WORKFLOW_STEPS.map((step, index) => {
              const isCurrent = step.id === activeScreen;
              const isCompleted = currentStepIndex > index;
              const isReachable = reachableSteps?.has(step.id) || isCurrent;

              const stateClass = isCurrent
                ? "is-current"
                : isCompleted
                  ? "is-completed"
                  : isReachable
                    ? "is-reachable"
                    : "is-locked";

              return (
                <li
                  key={step.id}
                  className={`app-stepper__item ${stateClass}`}
                >
                  <button
                    type="button"
                    className="app-stepper__btn"
                    onClick={() => isReachable && !isCurrent && onSelectStep?.(step.id)}
                    disabled={!isReachable}
                    aria-current={isCurrent ? "step" : undefined}
                  >
                    <span className="app-stepper__index" aria-hidden="true">
                      {isCompleted ? (
                        <IconCheck size={12} />
                      ) : (
                        step.stepNumber
                      )}
                    </span>
                    <span className="app-stepper__label">
                      <span className="app-stepper__label-full">
                        {step.label}
                      </span>
                      <span className="app-stepper__label-short">
                        {step.shortLabel}
                      </span>
                    </span>
                  </button>

                  {index < WORKFLOW_STEPS.length - 1 && (
                    <span className="app-stepper__connector" aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <div className="app-main">{children}</div>

      <footer className="app-footer">
        <div className="app-footer__inner">
          <span>Exterior Renovation Studio</span>
          <span className="app-footer__note">
            Planning &amp; estimation workspace · Rates shown are illustrative sample figures in INR
          </span>
        </div>
      </footer>
    </div>
  );
}

export default AppShell;
