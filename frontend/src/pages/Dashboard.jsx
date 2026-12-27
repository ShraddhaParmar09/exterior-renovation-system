
function Dashboard({ onCreateProject, backendMessage }) {
  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <div className="brand">
          <span className="brand-icon">⌂</span>
          <span>Exterior Renovation System</span>
        </div>
      </header>

      <section className="welcome-section">
        <p className="eyebrow">YOUR HOME, REIMAGINED</p>

        <h1>Transform your home's exterior.</h1>

        <p className="welcome-description">
          Upload a photograph of your house, explore renovation materials,
          preview design changes, and estimate your renovation costs.
        </p>

        <button
          className="primary-button"
          onClick={onCreateProject}
        >
          + Create New Project
        </button>

        <p className="connection-status">{backendMessage}</p>
      </section>

      <section className="projects-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR WORKSPACE</p>
            <h2>Previous Projects</h2>
          </div>
        </div>

        <div className="empty-projects">
          <div className="empty-icon">⌂</div>
          <h3>No projects yet</h3>
          <p>
            Your saved renovation projects will appear here.
            Start by creating your first project.
          </p>
        </div>
      </section>

      <section className="instructions-section">
        <p className="eyebrow">GETTING STARTED</p>
        <h2>How it works</h2>

        <div className="instructions-grid">
          <article className="instruction-card">
            <span className="step-number">01</span>
            <h3>Upload your house</h3>
            <p>Choose a photograph of your home's exterior.</p>
          </article>

          <article className="instruction-card">
            <span className="step-number">02</span>
            <h3>Select materials</h3>
            <p>Identify building sections and choose renovation materials.</p>
          </article>

          <article className="instruction-card">
            <span className="step-number">03</span>
            <h3>Preview renovation</h3>
            <p>Generate and review your redesigned exterior.</p>
          </article>

          <article className="instruction-card">
            <span className="step-number">04</span>
            <h3>Estimate your costs</h3>
            <p>Review quantities, material costs, and labour costs.</p>
          </article>
        </div>
      </section>

      <footer className="dashboard-footer">
        AI-Based Exterior House Renovation & Cost Estimation System
      </footer>
    </main>
  );
}

export default Dashboard;
