
import { useEffect, useState } from "react";
import api from "../services/api";
import "./RenovationPreview.css";

function getErrorMessage(error, fallback) {
  return (
    error.response?.data?.detail ||
    error.message ||
    fallback
  );
}

function getImageUrl(imagePath) {
  if (!imagePath) return "";

  const baseURL = api.defaults.baseURL.replace(/\/$/, "");
  const normalizedPath = imagePath.startsWith("/")
    ? imagePath
    : `/${imagePath}`;

  return `${baseURL}${normalizedPath}`;
}

function RenovationPreview({
  onBack,
  onContinue,
  uploadedProject,
  designVersionId,
}) {
  const projectId = uploadedProject?.project_id;
  const hasRequiredDetails = Boolean(projectId && designVersionId);

  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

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
          setError("");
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
  }, [projectId, designVersionId, retryCount]);

  const handleRetry = () => {
    setLoading(true);
    setError("");
    setRetryCount((count) => count + 1);
  };

  const displayedError = hasRequiredDetails
    ? error
    : "Project information or selected design version is missing. Please return to Material Selection.";

  return (
    <main className="screen-container renovation-preview-screen">
      <header className="screen-header renovation-preview-header">
        <button
          type="button"
          className="preview-back-button"
          onClick={onBack}
        >
          ← Back to Materials
        </button>

        <p className="eyebrow">STEP 04</p>

        <h1>Renovation Preview</h1>

        <p>
          Compare your original house photograph with the redesigned exterior
          using your selected materials.
        </p>
      </header>

      {loading && hasRequiredDetails && (
        <section className="preview-status">
          <div className="preview-loader" aria-hidden="true" />
          <h2>Generating Your Renovation Preview</h2>
          <p>
            Applying your selected materials to the confirmed building regions.
            This may take a few moments.
          </p>
        </section>
      )}

      {!loading && (!hasRequiredDetails || error) && (
        <section className="preview-status preview-error">
          <h2>Preview Generation Failed</h2>
          <p>{displayedError}</p>

          {hasRequiredDetails && (
            <button
              type="button"
              className="preview-primary-button"
              onClick={handleRetry}
            >
              Try Again
            </button>
          )}
        </section>
      )}

      {!loading && preview && (
        <>
          <section className="preview-version-summary">
            <div>
              <span className="preview-label">Active Design</span>
              <h2>{preview.design_version_name}</h2>
            </div>

            <div className="preview-assignment-count">
              <strong>{preview.total_assigned_regions}</strong>
              <span>Assigned Regions</span>
            </div>
          </section>

          <section className="preview-comparison">
            <article className="comparison-panel">
              <div className="comparison-panel-heading">
                <h2>Original House</h2>
                <span>Before</span>
              </div>

              <div className="preview-image-container">
                <img
                  src={getImageUrl(preview.original_image_url)}
                  alt="Original uploaded house"
                  className="preview-house-image"
                />
              </div>
            </article>

            <article className="comparison-panel">
              <div className="comparison-panel-heading">
                <h2>Redesigned House</h2>
                <span className="preview-after-label">After</span>
              </div>

              <div className="preview-image-container">
                <img
                  src={getImageUrl(preview.generated_image_url)}
                  alt="House with selected renovation materials applied"
                  className="preview-house-image"
                />
              </div>
            </article>
          </section>

          <section className="selected-materials">
            <div className="preview-section-heading">
              <div>
                <h2>Selected Materials</h2>
                <p>
                  Materials applied to the building regions in this design.
                </p>
              </div>

              <span className="preview-material-count">
                {preview.materials.length} Materials
              </span>
            </div>

            {preview.materials.length > 0 ? (
              <div className="preview-material-list">
                {preview.materials.map((material) => (
                  <article
                    className="preview-material-item"
                    key={material.region_id}
                  >
                    <div className="preview-material-region">
                      <span className="preview-label">Building Region</span>
                      <strong>{material.region_id}</strong>
                      <span>{material.region_type}</span>
                    </div>

                    <div className="preview-material-details">
                      <span className="preview-label">Applied Material</span>
                      <h3>{material.material_name}</h3>
                      <span>{material.category}</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p>No material assignments were returned.</p>
            )}
          </section>

          <div className="preview-notice">
            <strong>Preview Disclaimer</strong>
            <p>{preview.preview_notice}</p>
          </div>

          <div className="preview-actions">
            <button
              type="button"
              className="preview-secondary-button"
              onClick={onBack}
            >
              Change Materials
            </button>

            <button
              type="button"
              className="preview-secondary-button"
              onClick={handleRetry}
              disabled={loading}
            >
              Generate Another Preview
            </button>
          </div>

          <footer className="preview-footer">
            <button
              type="button"
              className="preview-primary-button"
              onClick={onContinue}
            >
              Continue to Estimation →
            </button>
          </footer>
        </>
      )}
    </main>
  );
}

export default RenovationPreview;
