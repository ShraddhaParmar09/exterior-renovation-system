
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
  estimationResult,
}) {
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
        <h2>Material Quantity Breakdown</h2>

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
                Status: {item.status.replaceAll("_", " ")}
              </p>

              {item.status === "calculated" ? (
                <>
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

                  <div className="report-summary-grid">
                    <div>
                      <span>Material Cost</span>
                      <strong>
                        {formatCurrency(item.material_cost)}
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
                </>
              ) : (
                <p>{item.message || "Calculation unavailable."}</p>
              )}
            </article>
          );
        })}
      </section>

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

      <button disabled>
        Download PDF Report
      </button>

      <button onClick={onDashboard}>
        Return to Dashboard
      </button>
    </main>
  );
}

export default FinalReport;
