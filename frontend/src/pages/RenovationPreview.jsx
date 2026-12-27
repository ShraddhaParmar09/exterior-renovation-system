
function RenovationPreview({ onBack, onContinue }) {
  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 04</p>
        <h1>Renovation Preview</h1>
        <p>
          Compare your original house photograph with the redesigned exterior.
        </p>
      </header>

      <section className="preview-comparison">
        <div className="comparison-panel">
          <h2>Original House</h2>
          <div className="image-placeholder">
            Original photograph will appear here.
          </div>
        </div>

        <div className="comparison-panel">
          <h2>Redesigned House</h2>
          <div className="image-placeholder">
            Renovation preview will appear here.
          </div>
        </div>
      </section>

      <section className="selected-materials">
        <h2>Selected Materials</h2>
        <p>Your applied renovation materials will appear here.</p>
      </section>

      <div className="preview-actions">
        <button disabled>Change Materials</button>
        <button disabled>Generate Another Preview</button>
      </div>

      <button onClick={onContinue}>
        Continue →
      </button>
    </main>
  );
}

export default RenovationPreview;
