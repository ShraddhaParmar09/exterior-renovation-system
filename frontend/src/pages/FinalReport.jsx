
import { useState } from "react";
import api from "../services/api";
import "./FinalReport.css";

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value) {
  if (value === null || value === undefined) {
    return "—";
  }

  return Number(value).toFixed(2);
}

function FinalReport({
  onBack,
  onDashboard,
  uploadedProject,
  estimationResult,
}) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  async function handleDownloadReport() {
    const projectId =
      uploadedProject?.project_id || estimationResult?.project_id;

    if (!projectId) {
      setDownloadError("Project ID is unavailable. Please reopen the project.");
      return;
    }

    try {
      setIsDownloading(true);
      setDownloadError("");

      const response = await api.get(
        `/api/projects/${projectId}/report`,
        {
          responseType: "blob",
        }
      );

      const pdfBlob = new Blob([response.data], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      const projectName =
        uploadedProject?.project_name || "exterior-renovation";

      const safeProjectName = projectName
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "");

      link.href = downloadUrl;
      link.download = `${safeProjectName || "exterior-renovation"}_report.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error("PDF download failed:", error);

      let message = "Unable to download the PDF report. Please try again.";

      if (error.response?.data instanceof Blob) {
        try {
          const errorData = await error.response.data.text();
          const parsedError = JSON.parse(errorData);
          message = parsedError.detail || message;
        } catch {
          // Keep the default error message.
        }
      } else if (error.response?.data?.detail) {
        message = error.response.data.detail;
      }

      setDownloadError(message);
    } finally {
      setIsDownloading(false);
    }
  }

  if (!estimationResult) {
    return (
      <main className="screen-container">
        <header className="screen-header">
          <button onClick={onBack}>← Back</button>
          <p className="eyebrow">STEP 10</p>
          <h1>Final Renovation Report</h1>
          <p>No estimation results are available.</p>
        </header>

        <button onClick={onDashboard}>
          Return to Dashboard
        </button>
      </main>
    );
  }

  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 10</p>
        <h1>Final Renovation Report</h1>
        <p>
          Review your renovation project summary, material requirements
          and estimated costs.
        </p>
      </header>

      <section className="report-section">
        <h2>Project Summary</h2>

        <div className="report-summary-grid">
          <div>
            <span>Project ID</span>
            <strong>{estimationResult.project_id}</strong>
          </div>

          <div>
            <span>Design Version</span>
            <strong>{estimationResult.design_version_name}</strong>
          </div>

          <div>
            <span>Total Assignments</span>
            <strong>{estimationResult.total_assignments}</strong>
          </div>

          <div>
            <span>Calculated Assignments</span>
            <strong>{estimationResult.calculated_assignments}</strong>
          </div>
        </div>
      </section>

      <section className="report-section">
        <h2>Area Calculations</h2>

        <div className="report-summary-grid">
          <div>
            <span>Gross Wall Area</span>
            <strong>
              {formatNumber(
                estimationResult.area_summary?.gross_wall_area_sq_ft
              )} sq ft
            </strong>
          </div>

          <div>
            <span>Openings Deduction</span>
            <strong>
              {formatNumber(
                estimationResult.area_summary?.opening_area_sq_ft
              )} sq ft
            </strong>
          </div>

          <div>
            <span>Net Paintable Wall Area</span>
            <strong>
              {formatNumber(
                estimationResult.area_summary?.net_paintable_area_sq_ft
              )} sq ft
            </strong>
          </div>
        </div>
      </section>

      <section className="report-section">
        <h2>Material Quantity and Cost Breakdown</h2>

        {estimationResult.results?.map((item) => {
          const isRailing = item.unit === "running ft";

          return (
            <article
              className="report-material-card"
              key={item.assignment_id}
            >
              <h3>{item.material_name}</h3>

              <p>
                {item.region_id} · {item.region_type} · {item.category}
              </p>

              <p>
                Status: {item.status?.replaceAll("_", " ")}
              </p>

              {item.status === "calculated" ? (
                <>
                  <h4>Measurement and Quantity</h4>

                  <div className="report-summary-grid">
                    {isRailing ? (
                      <div>
                        <span>Measured Railing Length</span>
                        <strong>
                          {formatNumber(item.measured_railing_length_ft)}
                          {" "}running ft
                        </strong>
                      </div>
                    ) : (
                      <div>
                        <span>Surface Area</span>
                        <strong>
                          {formatNumber(item.surface_area_sq_ft)} sq ft
                        </strong>
                      </div>
                    )}

                    <div>
                      <span>Base Quantity</span>
                      <strong>
                        {formatNumber(item.base_quantity)} {item.unit}
                      </strong>
                    </div>

                    <div>
                      <span>Wastage Quantity</span>
                      <strong>
                        {formatNumber(item.wastage_quantity)} {item.unit}
                      </strong>
                    </div>

                    {item.allowance_quantity > 0 && (
                      <div>
                        <span>Additional Allowance</span>
                        <strong>
                          {formatNumber(item.allowance_quantity)} {item.unit}
                        </strong>
                      </div>
                    )}

                    <div>
                      <span>Final Required Quantity</span>
                      <strong>
                        {formatNumber(item.final_quantity)} {item.unit}
                      </strong>
                    </div>
                  </div>

                  <h4>Calculation Assumptions</h4>

                  <div className="report-summary-grid">
                    <div>
                      <span>Material Coverage</span>
                      <strong>
                        {item.coverage_per_unit != null
                          ? `${formatNumber(item.coverage_per_unit)} sq ft / unit`
                          : "Not applicable"}
                      </strong>
                    </div>

                    <div>
                      <span>Wastage Percentage</span>
                      <strong>
                        {formatNumber(item.wastage_percentage)}%
                      </strong>
                    </div>

                    {item.coats != null && (
                      <div>
                        <span>Number of Coats</span>
                        <strong>{item.coats}</strong>
                      </div>
                    )}

                    {item.tile_width_ft != null && (
                      <div>
                        <span>Tile Width</span>
                        <strong>{formatNumber(item.tile_width_ft)} ft</strong>
                      </div>
                    )}

                    {item.tile_height_ft != null && (
                      <div>
                        <span>Tile Height</span>
                        <strong>{formatNumber(item.tile_height_ft)} ft</strong>
                      </div>
                    )}
                  </div>

                  <h4>Cost Calculation</h4>

                  <div className="report-summary-grid">
                    <div>
                      <span>Material Rate</span>
                      <strong>
                        {formatCurrency(item.material_rate)}
                        {" / "}
                        {item.material_rate_unit?.replace("INR / ", "") ||
                          item.billable_unit}
                      </strong>
                    </div>

                    <div>
                      <span>Material Cost</span>
                      <strong>
                        {formatCurrency(item.material_cost)}
                      </strong>
                    </div>

                    <div>
                      <span>Labour Calculation Method</span>
                      <strong>
                        {item.labour_method === "area"
                          ? "Area-based"
                          : "Quantity-based"}
                      </strong>
                    </div>

                    <div>
                      <span>Labour Rate</span>
                      <strong>
                        {formatCurrency(item.labour_rate)}
                        {" / "}
                        {item.labour_rate_unit?.replace("INR / ", "")}
                      </strong>
                    </div>

                    <div>
                      <span>Labour Cost Basis</span>
                      <strong>
                        {formatNumber(item.labour_cost_basis_quantity)}
                        {" "}
                        {item.labour_cost_basis_unit}
                      </strong>
                    </div>

                    <div>
                      <span>Labour Cost</span>
                      <strong>
                        {formatCurrency(item.labour_cost)}
                      </strong>
                    </div>

                    <div>
                      <span>Total Cost</span>
                      <strong>
                        {formatCurrency(item.total_cost)}
                      </strong>
                    </div>
                  </div>

                  <p>
                    Quantity calculation: {item.calculation_method}
                  </p>
                </>
              ) : (
                <p>{item.message || "Calculation unavailable."}</p>
              )}
            </article>
          );
        })}
      </section>

      {estimationResult.category_totals?.length > 0 && (
        <section className="report-section">
          <h2>Category-wise Cost Summary</h2>

          <div className="report-table-wrapper">
            <table className="report-cost-table">
              <thead>
                <tr>
                  <th>Material Category</th>
                  <th>Assignments</th>
                  <th>Material Cost</th>
                  <th>Labour Cost</th>
                  <th>Total Cost</th>
                </tr>
              </thead>

              <tbody>
                {estimationResult.category_totals.map((category) => (
                  <tr key={category.category}>
                    <td>{category.category}</td>
                    <td>{category.assignment_count}</td>
                    <td>{formatCurrency(category.material_cost)}</td>
                    <td>{formatCurrency(category.labour_cost)}</td>
                    <td>{formatCurrency(category.total_cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="report-section">
        <h2>Final Cost Breakdown</h2>

        <div className="report-cost-summary">
          <div>
            <span>Total Material Cost</span>
            <strong>
              {formatCurrency(estimationResult.total_material_cost)}
            </strong>
          </div>

          <div>
            <span>Total Labour Cost</span>
            <strong>
              {formatCurrency(estimationResult.total_labour_cost)}
            </strong>
          </div>

          <div className="report-grand-total">
            <span>Grand Total</span>
            <strong>
              {formatCurrency(estimationResult.grand_total)}
            </strong>
          </div>
        </div>

        <p className="report-notice">
          {estimationResult.notice}
        </p>
      </section>

      <section className="report-download-section">
        {downloadError && (
          <p className="report-download-error" role="alert">
            {downloadError}
          </p>
        )}

        <button
          className="report-download-button"
          onClick={handleDownloadReport}
          disabled={isDownloading}
        >
          {isDownloading
            ? "Generating PDF..."
            : "Download PDF Report"}
        </button>

        <button onClick={onDashboard}>
          Return to Dashboard
        </button>
      </section>
    </main>
  );
}

export default FinalReport;
