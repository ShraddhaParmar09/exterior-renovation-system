
import { useEffect, useState } from "react";
import api from "../services/api";
import "./Dashboard.css";

function Dashboard({
  onCreateProject,
  onOpenProject,
  backendMessage,
}) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchProjects = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/api/projects/");
      setProjects(response.data.projects || []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        "Unable to load saved projects."
      );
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
          setError(
            err.response?.data?.detail ||
            "Unable to load saved projects."
          );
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

  const formatDate = (dateString) => {
    if (!dateString) return "Date unavailable";

    return new Date(dateString).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const handleRename = async (project) => {
    const newName = window.prompt(
      "Enter a new project name:",
      project.project_name
    );

    if (newName === null) return;

    if (!newName.trim()) {
      window.alert("Project name cannot be empty.");
      return;
    }

    try {
      const response = await api.put(
        `/api/projects/${project.project_id}`,
        {
          project_name: newName.trim(),
        }
      );

      setProjects((currentProjects) =>
        currentProjects.map((item) =>
          item.project_id === project.project_id
            ? {
                ...item,
                ...response.data.project,
              }
            : item
        )
      );
    } catch (err) {
      window.alert(
        err.response?.data?.detail ||
        "Unable to rename the project."
      );
    }
  };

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

          {!loading && (
            <span className="project-count">
              {projects.length} projects
            </span>
          )}
        </div>

        {loading && (
          <div className="project-message">
            Loading your saved projects...
          </div>
        )}

        {error && (
          <div className="project-error" role="alert">
            <p>{error}</p>
            <button onClick={fetchProjects}>
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && projects.length === 0 && (
          <div className="empty-projects">
            <div className="empty-icon">⌂</div>
            <h3>No projects yet</h3>
            <p>
              Your saved renovation projects will appear here.
              Start by creating your first project.
            </p>
          </div>
        )}

        {!loading && !error && projects.length > 0 && (
          <div className="projects-grid">
            {projects.map((project) => (
              <article
                className="project-card"
                key={project.project_id}
              >
                <div className="project-card-top">
                  <div className="project-icon">⌂</div>
                  <span className="project-status">
                    {project.status}
                  </span>
                </div>

                <h3>{project.project_name}</h3>

                <p className="project-date">
                  Created {formatDate(project.created_at)}
                </p>

                <div className="project-actions">
                  <button
                    className="open-project-button"
                    onClick={() => onOpenProject(project.project_id)}
                  >
                    Open Project →
                  </button>

                  <button
                    className="rename-project-button"
                    onClick={() => handleRename(project)}
                  >
                    Rename
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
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
