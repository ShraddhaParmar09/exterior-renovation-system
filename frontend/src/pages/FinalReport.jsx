import { useState } from "react";
import api from "../services/api";
import {
  formatCurrency,
  formatNumber,
  getErrorMessage,
  getImageUrl,
} from "../utils/formatters";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconCheck,
  IconCheckCircle,
  IconCopy,
  IconDownload,
  IconFileText,
  IconHome,
  IconImage,
  IconInfo,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import MetricCard from "../components/MetricCard";
import StatusBadge from "../components/StatusBadge";
import "./FinalReport.css";

const PDF_PAGES = [
  { page: "01", label: "Project Overview & Original Photo" },
  { page: "02", label: "Redesigned Preview & Material Summary" },
  { page: "03", label: "Area & Quantity Estimation" },
  { page: "04", label: "Cost Estimation Breakdown" },
  { page: "05", label: "Assumptions & Limitations" },
];

function ReportPreviewImage({ src, alt, badgeLabel, badgeTone }) {
  const [failed, setFailed] = useState(false);

  return (
    <article className="surface-card report-preview-card">
      <div className="report-preview-card__head">
        <h3>{badgeLabel === "Before" ? "Original House" : "Redesigned House"}</h3>
        <StatusBadge label={badgeLabel} tone={badgeTone} />
      </div>
      <div className="report-preview-frame">
        {!src || failed ? (
          <div className="report-preview-fallback">
            <IconImage size={24} />
            <span>Preview image unavailable</span>
          </div>
        ) : (
          <img
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
          />
        )}
      </div>
    </article>
  );
}

function FinalReport({
  onBack,
  onDashboard,
  uploadedProject,
  estimationResult,
  onNotify,
}) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const [downloadSuccess, setDownloadSuccess] = useState("");
  const [copiedId, setCopiedId] = useState(false);

  const projectId = uploadedProject?.project_id || estimationResult?.project_id;
  const projectName = uploadedProject?.project_name || "Renovation Project";

  // Match the exact design-version preview path used by backend report_service.py
  const originalImageUrl = getImageUrl(uploadedProject?.image?.image_url);
  const versionPreviewPath =
    projectId && estimationResult?.design_version_id
      ? `/generated/${projectId}/${estimationResult.design_version_id}.png`
      : uploadedProject?.redesigned_image_url;
  const redesignedImageUrl = getImageUrl(versionPreviewPath);

  async function handleCopyId() {
    if (!projectId) return;
    try {
      await navigator.clipboard.writeText(projectId);
      setCopiedId(true);
      onNotify?.("Project ID copied to clipboard.", "success");
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      onNotify?.("Unable to copy Project ID.", "warning");
    }
  }

  async function handleDownloadReport() {
    if (!projectId) {
      setDownloadError("Project ID is unavailable. Please reopen the project.");
      return;
    }

    try {
      setIsDownloading(true);
      setDownloadError("");
      setDownloadSuccess("");

      const response = await api.get(`/api/projects/${projectId}/report`, {
        responseType: "blob",
      });

      const pdfBlob = new Blob([response.data], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      const safeProjectName = projectName
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "");

      const filename = `${safeProjectName || "exterior-renovation"}_report.pdf`;
      link.href = downloadUrl;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      const msg = `Downloaded ${filename}.`;
      setDownloadSuccess(msg);
      onNotify?.(msg, "success");
    } catch (error) {
      let message = "Unable to download the PDF report. Please try again.";

      if (error.response?.data instanceof Blob) {
        try {
          const errorData = await error.response.data.text();
          const parsedError = JSON.parse(errorData);
          message = parsedError.detail || message;
        } catch {
          // Keep default error message.
        }
      } else {
        message = getErrorMessage(error, message);
      }

      setDownloadError(message);
      onNotify?.(message, "danger");
    } finally {
      setIsDownloading(false);
    }
  }

  if (!estimationResult) {
    return (
      <main className="page-shell report-page">
        <header className="screen-header report-header">
          <div>
            <span className="eyebrow">Step 6 of 6</span>
            <h1>Final Renovation Report</h1>
          </div>
        </header>

        <EmptyState
          icon={<IconFileText size={22} />}
          title="No estimation results available"
          description="Generate and save a cost estimation in Step 5 before viewing or downloading the final renovation report."
          action={
            <div className="report-empty-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onBack}
              >
                <IconArrowLeft size={15} />
                <span>Go to Estimation</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onDashboard}
              >
                <IconHome size={15} />
                <span>Return to Projects</span>
              </button>
            </div>
          }
        />
      </main>
    );
  }

  return (
    <main className="page-shell report-page">
      <header className="screen-header report-header">
        <div>
          <span className="eyebrow">Step 6 of 6</span>
          <h1>Final Renovation Report</h1>
          <p>
            Review your saved design preview, region-wise material quantities,
            and cost estimate. Export the complete 5-page PDF built from the
            exact saved backend records.
          </p>
        </div>

        <div className="report-header__actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.print()}
          >
            <IconFileText size={15} />
            <span>Print Summary</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleDownloadReport}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <>
                <span className="spinner report-btn-spinner" aria-hidden="true" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <IconDownload size={16} />
                <span>Download PDF Report</span>
              </>
            )}
          </button>
        </div>
      </header>

      {downloadError && (
        <div className="callout callout--danger" role="alert">
          <IconAlertCircle size={16} />
          <span>{downloadError}</span>
        </div>
      )}

      {downloadSuccess && (
        <div className="callout callout--success" role="status">
          <IconCheckCircle size={16} />
          <span>{downloadSuccess}</span>
        </div>
      )}

      {/* Project Overview Card */}
      <section
        className="surface-card surface-card--padded report-overview"
        aria-labelledby="report-overview-heading"
      >
        <div className="report-overview__head">
          <div>
            <span className="eyebrow">Project Overview</span>
            <h2 id="report-overview-heading">{projectName}</h2>
          </div>
          <StatusBadge label="Report Ready" tone="success" dot />
        </div>

        <dl className="report-meta-grid">
          <div>
            <dt>Design Version</dt>
            <dd>{estimationResult.design_version_name}</dd>
          </div>
          <div>
            <dt>Assigned Regions</dt>
            <dd className="tabular-nums">
              {estimationResult.total_assignments}
            </dd>
          </div>
          <div>
            <dt>Calculated Regions</dt>
            <dd className="tabular-nums">
              {estimationResult.calculated_assignments}
            </dd>
          </div>
          <div>
            <dt>Project ID</dt>
            <dd className="report-id-row">
              <code className="mono">{projectId}</code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleCopyId}
                aria-label="Copy project ID"
                title="Copy project ID"
              >
                {copiedId ? <IconCheck size={13} /> : <IconCopy size={13} />}
              </button>
            </dd>
          </div>
        </dl>
      </section>

      {/* Executive Cost & Area KPIs */}
      <section className="report-kpi-grid" aria-label="Executive summary metrics">
        <MetricCard
          label="Total Material Cost"
          value={formatCurrency(estimationResult.total_material_cost)}
        />
        <MetricCard
          label="Total Labour Cost"
          value={formatCurrency(estimationResult.total_labour_cost)}
        />
        <MetricCard
          label="Grand Total"
          value={formatCurrency(estimationResult.grand_total)}
          hint="INR · matches PDF output"
          tone="accent"
        />
        <MetricCard
          label="Gross Wall Area"
          value={formatNumber(
            estimationResult.area_summary?.gross_wall_area_sq_ft
          )}
          unit="sq ft"
        />
        <MetricCard
          label="Openings Deduction"
          value={formatNumber(
            estimationResult.area_summary?.opening_area_sq_ft
          )}
          unit="sq ft"
        />
        <MetricCard
          label="Net Paintable Area"
          value={formatNumber(
            estimationResult.area_summary?.net_paintable_area_sq_ft
          )}
          unit="sq ft"
        />
      </section>

      {/* Before / After Preview */}
      <section
        className="report-section"
        aria-labelledby="report-preview-heading"
      >
        <div className="report-section__head">
          <h2 id="report-preview-heading">Renovation Preview</h2>
          <p>
            Visual comparison paired with{" "}
            <strong>{estimationResult.design_version_name}</strong>.
          </p>
        </div>

        <div className="report-preview-grid">
          <ReportPreviewImage
            src={originalImageUrl}
            alt="Original uploaded house exterior"
            badgeLabel="Before"
            badgeTone="neutral"
          />
          <ReportPreviewImage
            src={redesignedImageUrl}
            alt="Redesigned exterior material overlay preview"
            badgeLabel="After"
            badgeTone="accent"
          />
        </div>
      </section>

      {/* Category-wise Cost Summary */}
      {estimationResult.category_totals?.length > 0 && (
        <section
          className="report-section"
          aria-labelledby="report-category-heading"
        >
          <div className="report-section__head">
            <h2 id="report-category-heading">Category-wise Cost Summary</h2>
            <p>Material and labour subtotals grouped by material category.</p>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Material Category</th>
                  <th className="num">Assignments</th>
                  <th className="num">Material Cost</th>
                  <th className="num">Labour Cost</th>
                  <th className="num">Total Cost</th>
                </tr>
              </thead>
              <tbody>
                {estimationResult.category_totals.map((category) => (
                  <tr key={category.category}>
                    <td>
                      <strong>{category.category}</strong>
                    </td>
                    <td className="num">{category.assignment_count}</td>
                    <td className="num">
                      {formatCurrency(category.material_cost)}
                    </td>
                    <td className="num">
                      {formatCurrency(category.labour_cost)}
                    </td>
                    <td className="num">
                      <strong>{formatCurrency(category.total_cost)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="table-total-row">
                  <td>Grand Total</td>
                  <td className="num">
                    {estimationResult.calculated_assignments}
                  </td>
                  <td className="num">
                    {formatCurrency(estimationResult.total_material_cost)}
                  </td>
                  <td className="num">
                    {formatCurrency(estimationResult.total_labour_cost)}
                  </td>
                  <td className="num">
                    {formatCurrency(estimationResult.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* Region-wise Material Quantity & Cost Breakdown */}
      <section
        className="report-section"
        aria-labelledby="report-regions-heading"
      >
        <div className="report-section__head">
          <h2 id="report-regions-heading">
            Material Quantity &amp; Cost Breakdown
          </h2>
          <p>
            Detailed measurements, calculation assumptions, and cost basis for
            each building region.
          </p>
        </div>

        <div className="report-materials-list">
          {estimationResult.results?.map((item) => {
            const isRailing = item.unit === "running ft";

            return (
              <article
                className="surface-card report-material-card"
                key={item.assignment_id}
              >
                <div className="report-material-card__head">
                  <div>
                    <div className="report-material-card__meta">
                      <span className="report-region-chip">
                        {item.region_id}
                      </span>
                      <span>{item.region_type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                    </div>
                    <h3>{item.material_name}</h3>
                  </div>

                  <div className="report-material-card__right">
                    {item.status === "calculated" && (
                      <strong className="tabular-nums">
                        {formatCurrency(item.total_cost)}
                      </strong>
                    )}
                    <StatusBadge
                      label={item.status?.replaceAll("_", " ")}
                      tone={item.status === "calculated" ? "success" : "warning"}
                      dot
                    />
                  </div>
                </div>

                {item.status === "calculated" ? (
                  <div className="report-material-card__body">
                    <div className="report-detail-group">
                      <h4>Measurement &amp; Quantity</h4>
                      <dl className="report-detail-grid">
                        {isRailing ? (
                          <div>
                            <dt>Measured Railing Length</dt>
                            <dd className="tabular-nums">
                              {formatNumber(item.measured_railing_length_ft)}{" "}
                              running ft
                            </dd>
                          </div>
                        ) : (
                          <div>
                            <dt>Surface Area</dt>
                            <dd className="tabular-nums">
                              {formatNumber(item.surface_area_sq_ft)} sq ft
                            </dd>
                          </div>
                        )}
                        <div>
                          <dt>Base Quantity</dt>
                          <dd className="tabular-nums">
                            {formatNumber(item.base_quantity)} {item.unit}
                          </dd>
                        </div>
                        <div>
                          <dt>Wastage Quantity</dt>
                          <dd className="tabular-nums">
                            {formatNumber(item.wastage_quantity)} {item.unit}
                          </dd>
                        </div>
                        {item.allowance_quantity > 0 && (
                          <div>
                            <dt>Additional Allowance</dt>
                            <dd className="tabular-nums">
                              {formatNumber(item.allowance_quantity)}{" "}
                              {item.unit}
                            </dd>
                          </div>
                        )}
                        <div className="is-accent">
                          <dt>Final Required Quantity</dt>
                          <dd className="tabular-nums">
                            {formatNumber(item.final_quantity)} {item.unit}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="report-detail-group">
                      <h4>Calculation Assumptions</h4>
                      <dl className="report-detail-grid">
                        <div>
                          <dt>Material Coverage</dt>
                          <dd className="tabular-nums">
                            {item.coverage_per_unit != null
                              ? `${formatNumber(item.coverage_per_unit)} sq ft / unit`
                              : "Not applicable"}
                          </dd>
                        </div>
                        <div>
                          <dt>Wastage Percentage</dt>
                          <dd className="tabular-nums">
                            {formatNumber(item.wastage_percentage)}%
                          </dd>
                        </div>
                        {item.coats != null && (
                          <div>
                            <dt>Number of Coats</dt>
                            <dd className="tabular-nums">{item.coats}</dd>
                          </div>
                        )}
                        {item.tile_width_ft != null && (
                          <div>
                            <dt>Tile Width</dt>
                            <dd className="tabular-nums">
                              {formatNumber(item.tile_width_ft)} ft
                            </dd>
                          </div>
                        )}
                        {item.tile_height_ft != null && (
                          <div>
                            <dt>Tile Height</dt>
                            <dd className="tabular-nums">
                              {formatNumber(item.tile_height_ft)} ft
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="report-detail-group">
                      <h4>Cost Calculation</h4>
                      <dl className="report-detail-grid">
                        <div>
                          <dt>Material Rate</dt>
                          <dd className="tabular-nums">
                            {formatCurrency(item.material_rate)} /{" "}
                            {item.material_rate_unit?.replace("INR / ", "") ||
                              item.billable_unit}
                          </dd>
                        </div>
                        <div>
                          <dt>Material Cost</dt>
                          <dd className="tabular-nums">
                            {formatCurrency(item.material_cost)}
                          </dd>
                        </div>
                        <div>
                          <dt>Labour Method</dt>
                          <dd>
                            {item.labour_method === "area"
                              ? "Area-based"
                              : "Quantity-based"}
                          </dd>
                        </div>
                        <div>
                          <dt>Labour Rate</dt>
                          <dd className="tabular-nums">
                            {formatCurrency(item.labour_rate)} /{" "}
                            {item.labour_rate_unit?.replace("INR / ", "")}
                          </dd>
                        </div>
                        <div>
                          <dt>Labour Cost Basis</dt>
                          <dd className="tabular-nums">
                            {formatNumber(item.labour_cost_basis_quantity)}{" "}
                            {item.labour_cost_basis_unit}
                          </dd>
                        </div>
                        <div>
                          <dt>Labour Cost</dt>
                          <dd className="tabular-nums">
                            {formatCurrency(item.labour_cost)}
                          </dd>
                        </div>
                        <div className="is-accent">
                          <dt>Region Total</dt>
                          <dd className="tabular-nums">
                            {formatCurrency(item.total_cost)}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <p className="report-formula-line">
                      <strong>Quantity formula:</strong>{" "}
                      {item.calculation_method}
                    </p>
                  </div>
                ) : (
                  <div className="report-material-card__body">
                    <p className="report-unavailable-text">
                      {item.message || "Calculation unavailable."}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* PDF Report Structure Card */}
      <section
        className="surface-card surface-card--padded report-pdf-info"
        aria-labelledby="pdf-contents-heading"
      >
        <div className="report-pdf-info__head">
          <div>
            <h2 id="pdf-contents-heading">Included in the 5-Page PDF Report</h2>
            <p>
              Generated server-side using ReportLab directly from the saved
              estimate record so all figures remain identical.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleDownloadReport}
            disabled={isDownloading}
          >
            <IconDownload size={15} />
            <span>
              {isDownloading ? "Generating PDF..." : "Download PDF Report"}
            </span>
          </button>
        </div>

        <ol className="report-pdf-pages">
          {PDF_PAGES.map((item) => (
            <li key={item.page}>
              <span className="tabular-nums">{item.page}</span>
              <span>{item.label}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="callout callout--info">
        <IconInfo size={16} />
        <span>{estimationResult.notice}</span>
      </div>

      <footer className="report-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>Back to Estimation</span>
        </button>

        <button
          type="button"
          className="btn btn-dark"
          onClick={onDashboard}
        >
          <IconHome size={15} />
          <span>Return to Projects</span>
        </button>
      </footer>
    </main>
  );
}

export default FinalReport;
