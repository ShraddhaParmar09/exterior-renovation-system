import api from "../services/api";

export const WORKFLOW_STEPS = [
  { id: "upload", stepNumber: 1, label: "Upload", shortLabel: "Upload" },
  {
    id: "regions",
    stepNumber: 2,
    label: "Regions & Measurements",
    shortLabel: "Regions",
  },
  { id: "materials", stepNumber: 3, label: "Materials", shortLabel: "Materials" },
  { id: "preview", stepNumber: 4, label: "Preview", shortLabel: "Preview" },
  { id: "estimation", stepNumber: 5, label: "Estimate", shortLabel: "Estimate" },
  { id: "report", stepNumber: 6, label: "Report", shortLabel: "Report" },
];

export function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return "—";
  }

  return parsed.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatDate(dateString) {
  if (!dateString) return "Date unavailable";

  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getImageUrl(imagePath) {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath) || imagePath.startsWith("blob:")) {
    return imagePath;
  }

  const baseURL = (api.defaults.baseURL || "").replace(/\/$/, "");
  const normalizedPath = imagePath.startsWith("/")
    ? imagePath
    : `/${imagePath}`;

  return `${baseURL}${normalizedPath}`;
}

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  return (
    error?.response?.data?.detail ||
    error?.message ||
    fallback
  );
}

export function getStatusTone(status) {
  const normalized = String(status || "").toLowerCase().trim();

  if (
    normalized === "estimated" ||
    normalized === "calculated" ||
    normalized === "good" ||
    normalized === "confirmed" ||
    normalized === "connected"
  ) {
    return "success";
  }

  if (
    normalized === "preview generated" ||
    normalized === "in progress"
  ) {
    return "accent";
  }

  if (
    normalized === "uploaded" ||
    normalized === "draft"
  ) {
    return "info";
  }

  if (
    normalized.includes("warn") ||
    normalized.includes("missing") ||
    normalized.includes("pending") ||
    normalized.includes("incomplete")
  ) {
    return "warning";
  }

  if (
    normalized.includes("error") ||
    normalized.includes("fail") ||
    normalized.includes("offline")
  ) {
    return "danger";
  }

  return "neutral";
}
