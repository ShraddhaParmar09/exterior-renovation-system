
function RegionIdentification({ onBack, onContinue }) {
  const regions = [
    "Walls",
    "Windows",
    "Balconies",
    "Pillars / Columns",
    "Parapet Walls",
    "Gate Areas",
    "Roof Edges",
  ];

  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 02</p>
        <h1>Building Region Identification</h1>
        <p>
          Identify the different exterior sections of your house
          before selecting renovation materials.
        </p>
      </header>

      <section className="region-layout">
        <div className="region-image-placeholder">
          <h2>House Image</h2>
          <p>Your uploaded photograph will appear here.</p>
        </div>

        <div className="region-selection">
          <h2>Building Regions</h2>
          <p>Select the regions you want to renovate.</p>

          {regions.map((region) => (
            <label key={region} className="region-option">
              <input type="checkbox" />
              {region}
            </label>
          ))}

          <p className="region-note">
            Region selection and correction tools will be implemented
            in the building-region functionality milestone.
          </p>
        </div>
      </section>

      <button onClick={onContinue}>
        Continue →
      </button>
    </main>
  );
}

export default RegionIdentification;
