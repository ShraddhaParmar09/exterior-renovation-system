import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import api from "../services/api";
import {
  formatFileSize,
  getErrorMessage,
  getImageUrl,
} from "../utils/formatters";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheckCircle,
  IconImage,
  IconTrash,
  IconUpload,
} from "../components/Icons";
import StatusBadge from "../components/StatusBadge";
import "./UploadImage.css";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MIN_IMAGE_DIM = 300;

function describeFileRejection(rejectedFiles) {
  if (!rejectedFiles?.length) return "";

  const errors = rejectedFiles[0].errors || [];
  const codes = errors.map((item) => item.code);

  if (codes.includes("file-invalid-type")) {
    return "Unsupported file type. Only JPG, JPEG, and PNG images are accepted.";
  }

  if (codes.includes("file-too-large")) {
    return "File exceeds the 10 MB maximum size limit. Please choose a smaller photograph.";
  }

  if (codes.includes("too-many-files")) {
    return "Please upload a single exterior house photograph at a time.";
  }

  return errors[0]?.message || "Please select a JPG, JPEG, or PNG image smaller than 10 MB.";
}

function UploadImage({ onBack, onContinue, onUploadSuccess, onNotify }) {
  const [projectName, setProjectName] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [clientDims, setClientDims] = useState(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadResult, setUploadResult] = useState(null);

  const [frontendError, setFrontendError] = useState("");
  const [backendError, setBackendError] = useState("");
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!previewUrl) {
      return undefined;
    }

    let active = true;
    const probe = new window.Image();

    probe.onload = () => {
      if (active) {
        setClientDims({
          width: probe.naturalWidth,
          height: probe.naturalHeight,
        });
      }
    };

    probe.onerror = () => {
      if (active) {
        setClientDims(null);
      }
    };

    probe.src = previewUrl;

    return () => {
      active = false;
      probe.onload = null;
      probe.onerror = null;
    };
  }, [previewUrl]);

  const isLocked = uploading || Boolean(uploadResult);

  const onDrop = (acceptedFiles, rejectedFiles) => {
    setFrontendError("");
    setBackendError("");
    setUploadResult(null);
    setUploadProgress(0);
    setClientDims(null);
    onUploadSuccess(null);

    if (rejectedFiles.length > 0) {
      setSelectedFile(null);
      setPreviewUrl("");
      setFrontendError(describeFileRejection(rejectedFiles));
      return;
    }

    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    accept: {
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"],
    },
    maxSize: MAX_FILE_SIZE_BYTES,
    maxFiles: 1,
    multiple: false,
    disabled: isLocked,
    noClick: true,
    noKeyboard: true,
  });

  const handleUpload = async () => {
    setFrontendError("");
    setBackendError("");
    setNameError("");

    const trimmedName = projectName.trim();

    if (!trimmedName) {
      setNameError("Please enter a project name before uploading.");
      return;
    }

    if (!selectedFile) {
      setFrontendError("Please choose an exterior photograph first.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadResult(null);

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("project_name", trimmedName);

    try {
      const response = await api.post("/api/projects/upload", formData, {
        onUploadProgress: (event) => {
          if (event.total) {
            const percent = Math.round((event.loaded * 100) / event.total);
            setUploadProgress(Math.min(100, percent));
          }
        },
      });

      const result = {
        ...response.data,
        status: "Uploaded",
        image: {
          ...response.data.image,
          image_url: getImageUrl(response.data.image.image_url),
        },
      };

      setUploadProgress(100);
      setUploadResult(result);
      onUploadSuccess(result);
      onNotify?.(`Project "${result.project_name}" uploaded successfully.`, "success");
    } catch (err) {
      setBackendError(
        getErrorMessage(err, "Image upload failed. Please try again.")
      );
      setUploadProgress(0);
      onUploadSuccess(null);
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = () => {
    setSelectedFile(null);
    setPreviewUrl("");
    setClientDims(null);
    setUploadResult(null);
    setUploadProgress(0);
    setFrontendError("");
    setBackendError("");
    onUploadSuccess(null);
  };

  const clientDimsTooSmall =
    clientDims &&
    (clientDims.width < MIN_IMAGE_DIM || clientDims.height < MIN_IMAGE_DIM);

  const displayedWidth = uploadResult?.image?.width ?? clientDims?.width;
  const displayedHeight = uploadResult?.image?.height ?? clientDims?.height;
  const displayedSize = uploadResult?.image?.size_bytes ?? selectedFile?.size;

  return (
    <main className="page-shell upload-page">
      <header className="screen-header upload-header">
        <div>
          <span className="eyebrow">Step 1 of 6</span>
          <h1>Upload house photograph</h1>
          <p>
            Create a renovation project by uploading a clear, front-facing
            photograph of the building exterior. The server validates format,
            dimensions, brightness, and sharpness.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>Back to Projects</span>
        </button>
      </header>

      <div className="upload-workspace">
        {/* Left Column: Project Name + Dropzone + Validation Feedback */}
        <section className="upload-panel surface-card surface-card--padded">
          <div className="form-field">
            <label htmlFor="project-name">Project Name</label>
            <input
              id="project-name"
              type="text"
              className="input-control"
              value={projectName}
              onChange={(event) => {
                setProjectName(event.target.value);
                if (nameError) setNameError("");
              }}
              placeholder="e.g. West Elevation Renovation"
              maxLength={150}
              disabled={isLocked}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? "project-name-error" : "project-name-hint"}
            />
            <div className="upload-field-meta">
              {nameError ? (
                <span id="project-name-error" className="upload-field-error" role="alert">
                  {nameError}
                </span>
              ) : (
                <span id="project-name-hint" className="upload-field-hint">
                  Used on your dashboard, previews, and PDF report
                </span>
              )}
              <span className="upload-field-count tabular-nums">
                {projectName.length}/150
              </span>
            </div>
          </div>

          <div className="upload-dropzone-section">
            <div className="upload-label-row">
              <span className="upload-section-label">Exterior Photograph</span>
              {selectedFile && !isLocked && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={open}
                >
                  Replace file
                </button>
              )}
            </div>

            <div
              {...getRootProps()}
              className={[
                "upload-dropzone",
                isDragActive ? "is-drag-active" : "",
                selectedFile ? "has-file" : "",
                isLocked ? "is-disabled" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              role="region"
              aria-label="House photograph upload area"
              onClick={() => {
                if (!isLocked) open();
              }}
            >
              <input {...getInputProps()} />

              <div className="upload-dropzone__icon">
                <IconUpload size={22} />
              </div>

              <h2 className="upload-dropzone__title">
                {isDragActive
                  ? "Drop your photograph to select it"
                  : selectedFile
                    ? "Photograph ready to upload"
                    : "Drag and drop your house photograph"}
              </h2>

              <p className="upload-dropzone__hint">
                {selectedFile
                  ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                  : "Or browse from your device. Use a well-lit exterior photo for clearer previews."}
              </p>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={(event) => {
                  event.stopPropagation();
                  if (!isLocked) open();
                }}
                disabled={isLocked}
              >
                <IconImage size={15} />
                <span>{selectedFile ? "Choose Another Image" : "Choose Image"}</span>
              </button>
            </div>

            <dl className="upload-specs" aria-label="Upload requirements">
              <div>
                <dt>Formats</dt>
                <dd>JPG, JPEG, PNG</dd>
              </div>
              <div>
                <dt>Max Size</dt>
                <dd className="tabular-nums">10 MB</dd>
              </div>
              <div>
                <dt>Min Dimensions</dt>
                <dd className="tabular-nums">300 × 300 px</dd>
              </div>
            </dl>
          </div>

          {/* Distinct Frontend File Rejection Alert */}
          {frontendError && (
            <div className="callout callout--warning" role="alert">
              <IconAlertTriangle size={16} />
              <div>
                <strong>File rejected before upload:</strong> {frontendError}
              </div>
            </div>
          )}

          {/* Client-side Dimension Warning (non-blocking; backend validates definitively) */}
          {!uploadResult && !backendError && clientDimsTooSmall && (
            <div className="callout callout--warning" role="status">
              <IconAlertTriangle size={16} />
              <div>
                <strong>Low image resolution detected:</strong> This image is{" "}
                <span className="tabular-nums">
                  {clientDims.width} × {clientDims.height} px
                </span>
                . The backend requires at least 300 × 300 px and will reject smaller images.
              </div>
            </div>
          )}

          {/* Distinct Backend Validation Error Alert */}
          {backendError && (
            <div className="callout callout--danger" role="alert">
              <IconAlertCircle size={16} />
              <div>
                <strong>Server validation failed:</strong> {backendError}
              </div>
            </div>
          )}

          {/* Upload Progress Bar */}
          {uploading && (
            <div className="upload-progress" role="status" aria-live="polite">
              <div className="upload-progress__row">
                <span>
                  {uploadProgress < 100
                    ? "Uploading photograph..."
                    : "Validating image quality on server..."}
                </span>
                <span className="tabular-nums">{uploadProgress}%</span>
              </div>
              <div
                className="upload-progress__track"
                role="progressbar"
                aria-valuenow={uploadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="upload-progress__fill"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Preview + File Metadata + Backend Quality Check */}
        <section className="upload-preview-column">
          <div className="surface-card upload-preview-card">
            <div className="upload-card-head">
              <h2>Image Preview</h2>
              {selectedFile && !uploading && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleRemove}
                >
                  <IconTrash size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {previewUrl ? (
              <>
                <div className="upload-preview-frame">
                  <img
                    src={previewUrl}
                    alt="Selected house exterior preview"
                  />
                </div>

                <dl className="upload-metadata">
                  <div>
                    <dt>Filename</dt>
                    <dd className="upload-filename" title={selectedFile?.name}>
                      {selectedFile?.name || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>File Size</dt>
                    <dd className="tabular-nums">
                      {displayedSize ? formatFileSize(displayedSize) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Dimensions</dt>
                    <dd className="tabular-nums">
                      {displayedWidth && displayedHeight
                        ? `${displayedWidth} × ${displayedHeight} px`
                        : "Reading..."}
                    </dd>
                  </div>
                  <div>
                    <dt>Format</dt>
                    <dd>
                      {uploadResult?.image?.format ||
                        (selectedFile?.type
                          ? selectedFile.type.replace("image/", "").toUpperCase()
                          : "—")}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <div className="upload-preview-empty">
                <IconImage size={28} />
                <p>No image selected yet</p>
                <span>Your house photograph preview and metadata will appear here.</span>
              </div>
            )}
          </div>

          <div className="surface-card upload-quality-card">
            <div className="upload-card-head">
              <h2>Image Quality Check</h2>
              {uploadResult && (
                <StatusBadge
                  label={
                    uploadResult.quality.status === "good"
                      ? "Quality Good"
                      : "Warnings"
                  }
                  tone={uploadResult.quality.status === "good" ? "success" : "warning"}
                  dot
                />
              )}
              {uploading && <StatusBadge label="Checking..." tone="info" dot />}
              {!uploadResult && !uploading && backendError && (
                <StatusBadge label="Rejected" tone="danger" dot />
              )}
              {!uploadResult && !uploading && !backendError && (
                <StatusBadge label="Waiting" tone="neutral" />
              )}
            </div>

            <div className="upload-quality-body">
              {!uploadResult && !uploading && !backendError && (
                <p className="upload-quality-muted">
                  Upload a photograph to run server-side checks for resolution,
                  exposure brightness, and blur sharpness.
                </p>
              )}

              {uploading && (
                <div className="upload-quality-loading">
                  <div className="spinner" aria-hidden="true" />
                  <p>Uploading and analysing image quality...</p>
                </div>
              )}

              {backendError && !uploading && (
                <p className="upload-quality-muted">
                  Resolve the server validation error and upload a valid JPG or
                  PNG photograph to continue.
                </p>
              )}

              {uploadResult && !uploading && (
                <div className="upload-quality-result">
                  <div
                    className={`callout ${
                      uploadResult.quality.status === "good"
                        ? "callout--success"
                        : "callout--warning"
                    }`}
                  >
                    {uploadResult.quality.status === "good" ? (
                      <IconCheckCircle size={16} />
                    ) : (
                      <IconAlertTriangle size={16} />
                    )}
                    <div>
                      <strong>
                        {uploadResult.quality.status === "good"
                          ? "Image quality looks good."
                          : "Image uploaded with quality warnings."}
                      </strong>
                      {uploadResult.quality.messages?.length > 0 && (
                        <ul className="upload-warning-list">
                          {uploadResult.quality.messages.map((warning, index) => (
                            <li key={index}>{warning}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <dl className="upload-saved-summary">
                    <div>
                      <dt>Saved Project</dt>
                      <dd>{uploadResult.project_name}</dd>
                    </div>
                    <div>
                      <dt>Saved Resolution</dt>
                      <dd className="tabular-nums">
                        {uploadResult.image.width} × {uploadResult.image.height} px
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <footer className="upload-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>Back to Projects</span>
        </button>

        <div className="upload-footer__actions">
          {selectedFile && !uploadResult && (
            <button
              type="button"
              className="btn btn-dark btn-lg"
              onClick={handleUpload}
              disabled={uploading || !projectName.trim()}
            >
              <IconUpload size={16} />
              <span>{uploading ? "Uploading..." : "Upload Image"}</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={onContinue}
            disabled={!uploadResult || uploading}
          >
            <span>Continue to Regions</span>
            <IconArrowRight size={16} />
          </button>
        </div>
      </footer>
    </main>
  );
}

export default UploadImage;
