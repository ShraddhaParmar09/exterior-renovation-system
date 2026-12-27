
function Estimation({ onBack, onContinue }) {
  const estimationItems = [
    "Surface Area",
    "Material Quantity",
    "Wastage",
    "Coverage",
    "Material Rate",
    "Labour Rate",
    "Total Cost",
  ];

  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 05</p>
        <h1>Renovation Cost Estimation</h1>
        <p>
          Review the estimated material requirements and renovation costs.
        </p>
      </header>

      <section className="estimation-section">
        <h2>Cost and Quantity Breakdown</h2>

        <div className="estimation-table">
          {estimationItems.map((item) => (
            <div className="estimation-row" key={item}>
              <span>{item}</span>
              <span>To be calculated</span>
            </div>
          ))}
        </div>
      </section>

      <button onClick={onContinue}>
        Continue →
      </button>
    </main>
  );
}

export default Estimation;
