
function MaterialSelection({ onBack, onContinue }) {
  const categories = [
    "Exterior Paint",
    "Wall Cladding",
    "Stone Finish",
    "Tiles",
    "Roofing Materials",
  ];

  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>
        <p className="eyebrow">STEP 03</p>
        <h1>Material Selection</h1>
        <p>
          Explore available renovation materials for your house exterior.
        </p>
      </header>

      <section className="material-section">
        <h2>Material Categories</h2>

        <div className="material-grid">
          {categories.map((category) => (
            <article className="material-card" key={category}>
              <h3>{category}</h3>
              <p>Material options and descriptions will appear here.</p>
              <p>Coverage: To be specified</p>
              <p>Price per unit: To be specified</p>
              <button disabled>Apply Material</button>
            </article>
          ))}
        </div>
      </section>

      <button onClick={onContinue}>
        Continue →
      </button>
    </main>
  );
}

export default MaterialSelection;
