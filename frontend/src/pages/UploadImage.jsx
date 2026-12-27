
import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import api from "../services/api";

function UploadImage({ onBack, onContinue, onUploadSuccess }) {
  const [projectName, setProjectName] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const onDrop = (acceptedFiles, rejectedFiles) => {
    setError("");
    setUploadResult(null);
    onUploadSuccess(null);

    if (rejectedFiles.length > 0) {
      setSelectedFile(null);
      setPreviewUrl("");
      setError(
        "Please select a JPG, JPEG, or PNG image smaller than 10 MB."
      );
      return;
    }

    if (acceptedFiles.length > 0) {
      setSelectedFile(acceptedFiles[0]);
      setPreviewUrl(URL.createObjectURL(acceptedFiles[0]));
    }
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: {
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"],
    },
    maxSize: 10 * 1024 * 1024,
    maxFiles: 1,
    multiple: false,
    noClick: true,
    noKeyboard: true,
  });

  const handleUpload = async () => {
    if (!projectName.trim()) {
      setError("Please enter a project name.");
      return;
    }

    if (!selectedFile) {
      setError("Please select an image first.");
      return;
    }

    setUploading(true);
    setError("");
    setUploadResult(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("project_name", projectName.trim());

    try {
      const response = await api.post(
        "/api/projects/upload",
        formData
      );

      const result = {
        ...response.data,
        image: {
          ...response.data.image,
          image_url: `${api.defaults.baseURL}${response.data.image.image_url}`,
        },
      };

      setUploadResult(result);
      onUploadSuccess(result);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Image upload failed. Please try again."
      );
      onUploadSuccess(null);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setSelectedFile(null);
    setUploadResult(null);
    setError("");
    onUploadSuccess(null);
    setPreviewUrl("");
  };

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
        <div className="project-name-field">
          <label htmlFor="project-name">Project Name</label>
          <input
            id="project-name"
            type="text"
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            placeholder="e.g. My Home Renovation"
            maxLength={150}
            disabled={uploading || Boolean(uploadResult)}
          />
        </div>

        <div
          {...getRootProps()}
          className={`upload-placeholder ${isDragActive ? "drag-active" : ""}`}
        >
          <input {...getInputProps()} />

          <div className="upload-icon">↑</div>

          <h2>
            {isDragActive
              ? "Drop your image here"
              : "Upload exterior photograph"}
          </h2>

          <p>
            Drag and drop your image here, or choose a file.
          </p>

          <button
            type="button"
            onClick={open}
            disabled={uploading || Boolean(uploadResult)}
          >
            Choose Image
          </button>

          <p className="supported-formats">
            Supported formats: JPG, JPEG, PNG · Maximum size: 10 MB
          </p>
        </div>

        {previewUrl && (
          <div className="preview-placeholder">
            <h3>Image Preview</h3>

            <img
              src={previewUrl}
              alt="Selected house exterior"
              style={{
                width: "100%",
                maxHeight: "350px",
                objectFit: "contain",
                borderRadius: "8px",
              }}
            />

            <p>{selectedFile.name}</p>

            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
            >
              Remove Image
            </button>
          </div>
        )}

        <div className="quality-status">
          <h3>Image Quality Status</h3>

          {!uploadResult && !uploading && (
            <p>Waiting for image upload.</p>
          )}

          {uploading && <p>Uploading and validating image...</p>}

          {uploadResult && (
            <>
              <p>
                Project: {uploadResult.project_name}
              </p>

              <p>
                Status: {uploadResult.quality.status === "good"
                  ? "Image quality looks good."
                  : "Image uploaded with warnings."}
              </p>

              {uploadResult.quality.messages.map((warning, index) => (
                <p key={index}>{warning}</p>
              ))}

              <p>
                Dimensions: {uploadResult.image.width} ×{" "}
                {uploadResult.image.height} pixels
              </p>
            </>
          )}

          {error && <p role="alert">{error}</p>}
        </div>

        {selectedFile && !uploadResult && (
          <button
            type="button"
            onClick={handleUpload}
            disabled={uploading || !projectName.trim()}
          >
            {uploading ? "Uploading..." : "Upload Image"}
          </button>
        )}

        <button
          type="button"
          onClick={onContinue}
          disabled={!uploadResult || uploading}
        >
          Continue →
        </button>
      </section>
    </main>
  );
}

export default UploadImage;
