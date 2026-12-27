
function FinalReport({ onBack, onDashboard }) {
  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 06</p>
        <h1>Final Renovation Report</h1>
        <p>
          Review your renovation project summary and cost breakdown.
        </p>
      </header>

      <section className="report-section">
        <h2>Project Summary</h2>
        <p>Project details will appear here.</p>
      </section>

      <section className="report-images">
        <div className="image-placeholder">
          <h3>Original House Image</h3>
        </div>

        <div className="image-placeholder">
          <h3>Redesigned House Image</h3>
        </div>
      </section>

      <section className="report-section">
        <h2>Selected Materials</h2>
        <p>Selected renovation materials will appear here.</p>
      </section>

      <section className="report-section">
        <h2>Area and Quantity Calculations</h2>
        <p>Area and material quantity details will appear here.</p>
      </section>

      <section className="report-section">
        <h2>Cost Breakdown</h2>
        <p>Material costs, labour costs, and total cost will appear here.</p>
      </section>

      <button disabled>Download PDF Report</button>

      <button onClick={onDashboard}>
        Return to Dashboard
      </button>
    </main>
  );
}

export default FinalReport;
