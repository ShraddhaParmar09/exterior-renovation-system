import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import {
  formatDate,
  getErrorMessage,
  getImageUrl,
} from "../utils/formatters";
import {
  IconAlertTriangle,
  IconArrowRight,
  IconClose,
  IconEdit,
  IconFolder,
  IconImage,
  IconPlus,
  IconRefresh,
  IconSearch,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import MetricCard from "../components/MetricCard";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import "./Dashboard.css";

const STATUS_FILTERS = [
  "All",
  "Uploaded",
  "Preview Generated",
  "Estimated",
];

const WORKFLOW_OVERVIEW = [
  {
    step: "01",
    title: "Upload & Validate",
    description: "Add an exterior photo with automatic format, size, and quality checks.",
  },
  {
    step: "02",
    title: "Identify & Measure",
    description: "Outline building regions on canvas and record reference or manual dimensions.",
  },
  {
    step: "03",
    title: "Select & Preview",
    description: "Assign materials across design versions and compare before-and-after previews.",
  },
  {
    step: "04",
    title: "Estimate & Report",
    description: "Calculate quantities, material and labour costs, then export a 5-page PDF.",
  },
];

function ProjectThumbnail({ project }) {
  const [imgFailed, setImgFailed] = useState(false);

  const hasPreview = Boolean(project.redesigned_image_url);
  const imagePath = hasPreview
    ? project.redesigned_image_url
    : project.image?.image_url;
  const src = getImageUrl(imagePath);

  if (!src || imgFailed) {
    return (
      <div className="project-thumb project-thumb--fallback" aria-hidden="true">
        <IconImage size={26} />
        <span>No preview</span>
      </div>
    );
  }

  return (
    <div className="project-thumb">
      <img
        src={src}
        alt={`${project.project_name} exterior ${hasPreview ? "preview" : "photograph"}`}
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
      {hasPreview && (
        <span className="project-thumb__tag">Preview</span>
      )}
    </div>
  );
}

function Dashboard({
  onCreateProject,
  onOpenProject,
  onNotify,
  backendMessage,
}) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renaming, setRenaming] = useState(false);

  const fetchProjects = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/api/projects/");
      setProjects(response.data.projects || []);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load saved projects."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    const loadProjects = async () => {
      try {
        const response = await api.get("/api/projects/");

        if (active) {
          setProjects(response.data.projects || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, "Unable to load saved projects."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadProjects();

    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => {
    const counts = {
      total: projects.length,
      Uploaded: 0,
      "Preview Generated": 0,
      Estimated: 0,
    };

    projects.forEach((project) => {
      if (project.status in counts) {
        counts[project.status] += 1;
      }
    });

    return counts;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return projects.filter((project) => {
      const matchesStatus =
        statusFilter === "All" || project.status === statusFilter;

      const matchesQuery =
        !query ||
        (project.project_name || "").toLowerCase().includes(query) ||
        (project.project_id || "").toLowerCase().includes(query);

      return matchesStatus && matchesQuery;
    });
  }, [projects, searchQuery, statusFilter]);

  const openRenameModal = (project) => {
    setRenameTarget(project);
    setRenameValue(project.project_name || "");
    setRenameError("");
  };

  const closeRenameModal = () => {
    if (renaming) return;
    setRenameTarget(null);
    setRenameValue("");
    setRenameError("");
  };

  const handleRenameSubmit = async (event) => {
    event.preventDefault();
    if (!renameTarget || renaming) return;

    const trimmed = renameValue.trim();

    if (!trimmed) {
      setRenameError("Project name cannot be empty.");
      return;
    }

    if (trimmed.length > 150) {
      setRenameError("Project name cannot exceed 150 characters.");
      return;
    }

    if (trimmed === renameTarget.project_name) {
      closeRenameModal();
      return;
    }

    setRenaming(true);
    setRenameError("");

    try {
      const response = await api.put(
        `/api/projects/${renameTarget.project_id}`,
        { project_name: trimmed }
      );

      const updatedProject = response.data.project;

      setProjects((currentProjects) =>
        currentProjects.map((item) =>
          item.project_id === renameTarget.project_id
            ? { ...item, ...updatedProject }
            : item
        )
      );

      onNotify?.(`Renamed project to "${trimmed}".`, "success");
      setRenameTarget(null);
      setRenameValue("");
    } catch (err) {
      setRenameError(getErrorMessage(err, "Unable to rename the project."));
    } finally {
      setRenaming(false);
    }
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || statusFilter !== "All";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("All");
  };

  const isBackendOffline = backendMessage === "Backend connection failed";

  return (
    <main className="page-shell dashboard-page">
      <header className="dashboard-heading">
        <div>
          <span className="eyebrow">Workspace</span>
          <h1>Renovation Projects</h1>
          <p className="dashboard-subtitle">
            Manage exterior photographs, building region definitions, material
            designs, and cost estimates in one place.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={onCreateProject}
        >
          <IconPlus size={18} />
          <span>New Project</span>
        </button>
      </header>

      {isBackendOffline && (
        <div className="callout callout--danger dashboard-offline-banner" role="alert">
          <IconAlertTriangle size={16} />
          <div>
            <strong>Backend service unreachable.</strong> Confirm the FastAPI
            server is running and accessible, then retry loading your projects.
          </div>
        </div>
      )}

      <section
        className="dashboard-stats"
        aria-label="Project summary"
      >
        <MetricCard
          label="Total Projects"
          value={loading ? "—" : stats.total}
          hint="Saved in workspace"
        />
        <MetricCard
          label="Uploaded"
          value={loading ? "—" : stats.Uploaded}
          hint="Awaiting preview"
        />
        <MetricCard
          label="Previews Ready"
          value={loading ? "—" : stats["Preview Generated"]}
          hint="Material overlay generated"
        />
        <MetricCard
          label="Estimated"
          value={loading ? "—" : stats.Estimated}
          hint="Cost estimate saved"
          tone={!loading && stats.Estimated > 0 ? "accent" : "default"}
        />
      </section>

      <section className="dashboard-projects" aria-labelledby="projects-heading">
        <div className="dashboard-toolbar">
          <div className="dashboard-toolbar__title">
            <h2 id="projects-heading">All Projects</h2>
            {!loading && !error && (
              <span className="dashboard-count tabular-nums">
                {hasActiveFilters
                  ? `${filteredProjects.length} of ${projects.length}`
                  : projects.length}
              </span>
            )}
          </div>

          <div className="dashboard-controls">
            <div className="dashboard-search">
              <IconSearch size={15} className="dashboard-search__icon" />
              <label htmlFor="project-search" className="sr-only">
                Search projects by name
              </label>
              <input
                id="project-search"
                type="search"
                className="input-control dashboard-search__input"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="dashboard-search__clear"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={fetchProjects}
              disabled={loading}
              aria-label="Refresh projects"
            >
              <IconRefresh size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {!loading && !error && projects.length > 0 && (
          <div
            className="dashboard-filters"
            role="group"
            aria-label="Filter projects by status"
          >
            {STATUS_FILTERS.map((status) => {
              const count = status === "All" ? stats.total : stats[status] || 0;
              const isActive = statusFilter === status;

              return (
                <button
                  key={status}
                  type="button"
                  className={`filter-pill ${isActive ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={isActive}
                >
                  <span>{status}</span>
                  <span className="filter-pill__count tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {loading && (
          <div className="projects-grid" aria-busy="true" aria-label="Loading saved projects">
            {Array.from({ length: 6 }).map((_, index) => (
              <div className="project-skeleton surface-card" key={index}>
                <div className="skeleton-box project-skeleton__thumb" />
                <div className="project-skeleton__body">
                  <div className="skeleton-box project-skeleton__line" />
                  <div className="skeleton-box project-skeleton__line--short" />
                  <div className="skeleton-box project-skeleton__actions" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <EmptyState
            tone="danger"
            icon={<IconAlertTriangle size={22} />}
            title="Unable to load saved projects"
            description={error}
            action={
              <button
                type="button"
                className="btn btn-secondary"
                onClick={fetchProjects}
              >
                <IconRefresh size={15} />
                <span>Try Again</span>
              </button>
            }
          />
        )}

        {!loading && !error && projects.length === 0 && (
          <EmptyState
            icon={<IconFolder size={22} />}
            title="No renovation projects yet"
            description="Upload an exterior photograph of a house to outline regions, assign materials, generate previews, and build a cost estimate."
            action={
              <button
                type="button"
                className="btn btn-primary"
                onClick={onCreateProject}
              >
                <IconPlus size={16} />
                <span>Create First Project</span>
              </button>
            }
          />
        )}

        {!loading && !error && projects.length > 0 && filteredProjects.length === 0 && (
          <EmptyState
            icon={<IconSearch size={20} />}
            title="No matching projects"
            description="No saved projects match your current search query or status filter."
            action={
              <button
                type="button"
                className="btn btn-secondary"
                onClick={clearFilters}
              >
                <span>Clear Filters</span>
              </button>
            }
          />
        )}

        {!loading && !error && filteredProjects.length > 0 && (
          <div className="projects-grid">
            {filteredProjects.map((project) => {
              const hasDimensions =
                project.image?.width && project.image?.height;

              return (
                <article
                  className="project-card surface-card"
                  key={project.project_id}
                >
                  <button
                    type="button"
                    className="project-card__media"
                    onClick={() => onOpenProject(project.project_id)}
                    aria-label={`Open ${project.project_name}`}
                  >
                    <ProjectThumbnail project={project} />
                  </button>

                  <div className="project-card__body">
                    <div className="project-card__header">
                      <h3 title={project.project_name}>
                        {project.project_name}
                      </h3>
                      <StatusBadge label={project.status} dot />
                    </div>

                    <dl className="project-card__meta">
                      <div>
                        <dt>Created</dt>
                        <dd>{formatDate(project.created_at)}</dd>
                      </div>
                      {hasDimensions && (
                        <div>
                          <dt>Resolution</dt>
                          <dd className="tabular-nums">
                            {project.image.width} × {project.image.height} px
                          </dd>
                        </div>
                      )}
                    </dl>

                    <div className="project-card__actions">
                      <button
                        type="button"
                        className="btn btn-dark btn-sm project-card__open"
                        onClick={() => onOpenProject(project.project_id)}
                      >
                        <span>Open Project</span>
                        <IconArrowRight size={14} />
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openRenameModal(project)}
                        aria-label={`Rename ${project.project_name}`}
                      >
                        <IconEdit size={13} />
                        <span>Rename</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="dashboard-workflow" aria-labelledby="workflow-heading">
        <div className="dashboard-workflow__head">
          <span className="eyebrow">Workflow</span>
          <h2 id="workflow-heading">How Exterior Renovation Studio works</h2>
        </div>

        <ol className="workflow-strip">
          {WORKFLOW_OVERVIEW.map((item) => (
            <li className="workflow-step surface-card" key={item.step}>
              <span className="workflow-step__num tabular-nums">{item.step}</span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <Modal
        isOpen={Boolean(renameTarget)}
        title="Rename project"
        description="Update the display name for this saved renovation project."
        onClose={closeRenameModal}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeRenameModal}
              disabled={renaming}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="rename-project-form"
              className="btn btn-primary"
              disabled={renaming || !renameValue.trim()}
            >
              {renaming ? "Saving..." : "Save Name"}
            </button>
          </>
        }
      >
        <form id="rename-project-form" onSubmit={handleRenameSubmit}>
          <div className="form-field">
            <label htmlFor="rename-project-input">Project Name</label>
            <input
              id="rename-project-input"
              type="text"
              className="input-control"
              value={renameValue}
              onChange={(event) => {
                setRenameValue(event.target.value);
                if (renameError) setRenameError("");
              }}
              maxLength={150}
              placeholder="e.g. North Facade Renovation"
              disabled={renaming}
            />
            <div className="rename-meta">
              <span className="rename-meta__hint">
                Maximum 150 characters
              </span>
              <span className="rename-meta__count tabular-nums">
                {renameValue.length}/150
              </span>
            </div>
          </div>

          {renameError && (
            <div className="callout callout--danger rename-error" role="alert">
              <IconAlertTriangle size={15} />
              <span>{renameError}</span>
            </div>
          )}
        </form>
      </Modal>
    </main>
  );
}

export default Dashboard;
