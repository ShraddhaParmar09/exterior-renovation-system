
function UploadImage({ onBack, onContinue }) {
  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back to Dashboard</button>
        <p className="eyebrow">STEP 01</p>
        <h1>Upload your house image</h1>
        <p>
          Start your renovation project by providing a photograph
          of your home's exterior.
        </p>
      </header>

      <section className="upload-section">
        <div className="upload-placeholder">
          <div className="upload-icon">↑</div>
          <h2>Upload exterior photograph</h2>
          <p>Choose an image of your house to get started.</p>
          <p className="supported-formats">
            Supported formats: JPG, JPEG, PNG
          </p>
        </div>

        <div className="preview-placeholder">
          <h3>Image Preview</h3>
          <p>Your uploaded photograph will appear here.</p>
        </div>

        <div className="quality-status">
          <h3>Image Quality Status</h3>
          <p>Waiting for image upload.</p>
        </div>
      </section>

      <button onClick={onContinue}>
        Continue →
      </button>
    </main>
  );
}

export default UploadImage;
