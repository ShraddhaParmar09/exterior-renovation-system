import { useEffect, useState } from "react";
import api from "../services/api";
import { getErrorMessage, getImageUrl } from "../utils/formatters";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconInfo,
  IconLayers,
  IconRefresh,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import StatusBadge from "../components/StatusBadge";
import "./MaterialSelection.css";
import "./RenovationPreview.css";

const VIEW_MODES = [
  { id: "side-by-side", label: "Side by Side" },
  { id: "split", label: "Split Slider" },
  { id: "original", label: "Original" },
  { id: "redesigned", label: "Redesigned" },
];

function RenovationPreview({
  onBack,
  onContinue,
  uploadedProject,
  designVersionId,
  onDesignVersionChange,
  onNotify,
}) {
  const projectId = uploadedProject?.project_id;
  const hasRequiredDetails = Boolean(projectId && designVersionId);

  const [versions, setVersions] = useState([]);
  const [preview, setPreview] = useState(null);
  const [previewTimestamp, setPreviewTimestamp] = useState(() => Date.now());
  const [loading, setLoading] = useState(hasRequiredDetails);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [viewMode, setViewMode] = useState("side-by-side");
  const [splitPos, setSplitPos] = useState(50);

  // Load design versions so users can switch between saved versions right here
  useEffect(() => {
    if (!projectId) return undefined;

    let cancelled = false;

    api
      .get(`/api/projects/${projectId}/design-versions`)
      .then((response) => {
        if (!cancelled) {
          setVersions(response.data.versions || []);
        }
      })
      .catch(() => {
        // Non-blocking: preview still works with the active designVersionId
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    let cancelled = false;

    async function fetchPreview() {
      if (!projectId || !designVersionId) {
        return;
      }

      try {
        const response = await api.post(
          `/api/projects/${projectId}/design-versions/${designVersionId}/preview`
        );

        if (!cancelled) {
          setPreview(response.data);
          setPreviewTimestamp(Date.now());
          setError("");
          if (retryCount > 0) {
            onNotify?.("Renovation preview regenerated.", "success");
          }
        }
      } catch (previewError) {
        if (!cancelled) {
          setPreview(null);
          setError(
            getErrorMessage(
              previewError,
              "Unable to generate the renovation preview."
            )
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchPreview();

    return () => {
      cancelled = true;
    };
  }, [projectId, designVersionId, retryCount, onNotify]);

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setRetryCount((count) => count + 1);
  };

  const handleVersionSelect = (nextVersionId) => {
    if (!nextVersionId || nextVersionId === designVersionId) return;
    setLoading(true);
    setError("");
    setPreview(null);
    onDesignVersionChange?.(nextVersionId);
  };

  const displayedError = hasRequiredDetails
    ? error
    : "Project information or selected design version is missing. Please return to Material Selection.";

  const originalUrl = preview ? getImageUrl(preview.original_image_url) : "";
  const generatedUrl = preview
    ? `${getImageUrl(preview.generated_image_url)}?v=${previewTimestamp}`
    : "";

  return (
    <main className="page-shell preview-page">
      <header className="screen-header preview-header">
        <div>
          <span className="eyebrow">Step 4 of 6</span>
          <h1>Renovation Preview</h1>
          <p>
            Compare your original house photograph against the generated
            material overlay preview across your saved design versions.
          </p>
        </div>

        {preview && !loading && (
          <StatusBadge
            label={`${preview.total_assigned_regions} region${
              preview.total_assigned_regions === 1 ? "" : "s"
            } applied`}
            tone="accent"
            dot
          />
        )}
      </header>

      {/* Design Version & Generation Controls Bar */}
      {hasRequiredDetails && (
        <section
          className="surface-card preview-control-bar"
          aria-label="Preview controls"
        >
          <div className="preview-version-picker">
            <label htmlFor="preview-version-select">Design Version</label>
            {versions.length > 0 ? (
              <select
                id="preview-version-select"
                className="select-control"
                value={designVersionId}
                onChange={(event) => handleVersionSelect(event.target.value)}
                disabled={loading}
              >
                {versions.map((version) => (
                  <option
                    key={version.design_version_id}
                    value={version.design_version_id}
                  >
                    {version.name} (v{version.version_number})
                  </option>
                ))}
              </select>
            ) : (
              <span className="preview-version-static">
                {preview?.design_version_name || "Active design"}
              </span>
            )}
          </div>

          <div className="preview-control-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onBack}
            >
              <IconLayers size={14} />
              <span>Change Materials</span>
            </button>

            <button
              type="button"
              className="btn btn-dark btn-sm"
              onClick={handleRetry}
              disabled={loading}
            >
              <IconRefresh size={14} />
              <span>{loading ? "Generating..." : "Regenerate Preview"}</span>
            </button>
          </div>
        </section>
      )}

      {/* Loading State */}
      {loading && hasRequiredDetails && (
        <section className="surface-card preview-loading-card" role="status">
          <div className="spinner spinner--lg" aria-hidden="true" />
          <h2>Generating Renovation Preview</h2>
          <p>
            Applying your selected material textures to the confirmed building
            region masks. This usually takes a few seconds.
          </p>
        </section>
      )}

      {/* Error State */}
      {!loading && (!hasRequiredDetails || error) && (
        <EmptyState
          tone="danger"
          icon={<IconAlertTriangle size={22} />}
          title="Preview generation failed"
          description={displayedError}
          action={
            <div className="preview-error-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onBack}
              >
                <IconArrowLeft size={15} />
                <span>Back to Materials</span>
              </button>
              {hasRequiredDetails && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRetry}
                >
                  <IconRefresh size={15} />
                  <span>Try Again</span>
                </button>
              )}
            </div>
          }
        />
      )}

      {/* Loaded Comparison & Materials */}
      {!loading && preview && (
        <>
          {/* View Mode Bar */}
          <div className="preview-mode-bar">
            <div
              className="preview-segmented"
              role="group"
              aria-label="Comparison view mode"
            >
              {VIEW_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={`preview-segmented__btn ${
                    viewMode === mode.id ? "is-active" : ""
                  }`}
                  onClick={() => setViewMode(mode.id)}
                  aria-pressed={viewMode === mode.id}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {viewMode === "split" && (
              <span className="preview-split-hint tabular-nums">
                Reveal: {splitPos}% Redesigned
              </span>
            )}
          </div>

          {/* Side by Side */}
          {viewMode === "side-by-side" && (
            <section
              className="preview-comparison-grid"
              aria-label="Before and after comparison"
            >
              <article className="surface-card preview-panel">
                <div className="preview-panel__head">
                  <h2>Original House</h2>
                  <StatusBadge label="Before" tone="neutral" />
                </div>
                <div className="preview-image-frame">
                  <img
                    src={originalUrl}
                    alt="Original uploaded house exterior"
                  />
                </div>
              </article>

              <article className="surface-card preview-panel">
                <div className="preview-panel__head">
                  <h2>Redesigned House</h2>
                  <StatusBadge label="After" tone="accent" />
                </div>
                <div className="preview-image-frame">
                  <img
                    src={generatedUrl}
                    alt="House exterior with selected renovation materials applied"
                  />
                </div>
              </article>
            </section>
          )}

          {/* Interactive Split Slider */}
          {viewMode === "split" && (
            <section
              className="surface-card preview-split-card"
              aria-label="Interactive before and after split slider"
            >
              <div className="preview-panel__head">
                <h2>Before / After Split Comparison</h2>
                <div className="preview-split-badges">
                  <StatusBadge label="Left: Original" tone="neutral" />
                  <StatusBadge label="Right: Redesigned" tone="accent" />
                </div>
              </div>

              <div className="preview-split-stage">
                <img
                  src={originalUrl}
                  alt="Original uploaded house exterior"
                  className="preview-split-base"
                />
                <div
                  className="preview-split-overlay"
                  style={{
                    clipPath: `inset(0 0 0 ${splitPos}%)`,
                  }}
                >
                  <img
                    src={generatedUrl}
                    alt="Redesigned house exterior overlay"
                  />
                </div>
                <div
                  className="preview-split-divider"
                  style={{ left: `${splitPos}%` }}
                  aria-hidden="true"
                >
                  <span className="preview-split-handle">‹ ›</span>
                </div>
                <label htmlFor="preview-split-range" className="sr-only">
                  Adjust before and after comparison slider
                </label>
                <input
                  id="preview-split-range"
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(event) => setSplitPos(Number(event.target.value))}
                  className="preview-split-input"
                />
              </div>
            </section>
          )}

          {/* Single Original / Redesigned View */}
          {(viewMode === "original" || viewMode === "redesigned") && (
            <section className="surface-card preview-panel">
              <div className="preview-panel__head">
                <h2>
                  {viewMode === "original"
                    ? "Original House"
                    : "Redesigned House"}
                </h2>
                <StatusBadge
                  label={viewMode === "original" ? "Before" : "After"}
                  tone={viewMode === "original" ? "neutral" : "accent"}
                />
              </div>
              <div className="preview-image-frame preview-image-frame--single">
                <img
                  src={viewMode === "original" ? originalUrl : generatedUrl}
                  alt={
                    viewMode === "original"
                      ? "Original uploaded house exterior"
                      : "House exterior with selected renovation materials applied"
                  }
                />
              </div>
            </section>
          )}

          {/* Applied Materials Summary */}
          <section
            className="preview-materials-section"
            aria-labelledby="applied-materials-heading"
          >
            <div className="preview-materials-head">
              <div>
                <h2 id="applied-materials-heading">Applied Materials</h2>
                <p>
                  Materials overlaid onto each confirmed region in{" "}
                  <strong>{preview.design_version_name}</strong>.
                </p>
              </div>
              <span className="preview-count-chip tabular-nums">
                {preview.materials.length} material
                {preview.materials.length === 1 ? "" : "s"}
              </span>
            </div>

            {preview.materials.length > 0 ? (
              <div className="preview-materials-grid">
                {preview.materials.map((material) => (
                  <article
                    className="surface-card preview-material-card"
                    key={material.region_id}
                  >
                    <div
                      className={`material-swatch-mini texture-${material.texture_preview}`}
                      aria-hidden="true"
                    />
                    <div className="preview-material-card__info">
                      <div className="preview-material-card__meta">
                        <span className="preview-region-pill">
                          {material.region_id}
                        </span>
                        <span className="preview-region-type">
                          {material.region_type}
                        </span>
                      </div>
                      <h3>{material.material_name}</h3>
                      <p>{material.category}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="preview-empty-materials">
                No material assignments were returned for this design version.
              </p>
            )}
          </section>

          <div className="callout callout--warning">
            <IconInfo size={16} />
            <div>
              <strong>Preview Approximation:</strong> {preview.preview_notice}
            </div>
          </div>

          <footer className="preview-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBack}
            >
              <IconArrowLeft size={15} />
              <span>Back to Materials</span>
            </button>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onContinue}
            >
              <span>Continue to Estimation</span>
              <IconArrowRight size={16} />
            </button>
          </footer>
        </>
      )}
    </main>
  );
}

export default RenovationPreview;
