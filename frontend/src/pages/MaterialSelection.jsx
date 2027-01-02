import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { formatCurrency, getErrorMessage } from "../utils/formatters";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconCheckCircle,
  IconClose,
  IconInfo,
  IconLayers,
  IconPlus,
  IconRefresh,
  IconSearch,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import Modal from "../components/Modal";
import StatusBadge from "../components/StatusBadge";
import "./MaterialSelection.css";

function MaterialSelection({
  onBack,
  onContinue,
  uploadedProject,
  onNotify,
}) {
  const projectId = uploadedProject?.project_id;

  const [materials, setMaterials] = useState([]);
  const [regions, setRegions] = useState([]);
  const [versions, setVersions] = useState([]);
  const [selectedRegionId, setSelectedRegionId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [suitableCategories, setSuitableCategories] = useState([]);

  const [activeCategory, setActiveCategory] = useState("All Suitable");
  const [searchQuery, setSearchQuery] = useState("");
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [newVersionName, setNewVersionName] = useState("");
  const [versionModalError, setVersionModalError] = useState("");

  const [loading, setLoading] = useState(true);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [versionSaving, setVersionSaving] = useState(false);
  const [savingMaterialId, setSavingMaterialId] = useState("");
  const [error, setError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const selectedRegion = regions.find(
    (region) => region.region_id === selectedRegionId
  );

  const selectedVersion = versions.find(
    (version) => version.design_version_id === selectedVersionId
  );

  const currentAssignment = assignments.find(
    (assignment) => assignment.region_id === selectedRegionId
  );

  const assignmentsByRegion = useMemo(() => {
    const map = {};
    assignments.forEach((item) => {
      map[item.region_id] = item;
    });
    return map;
  }, [assignments]);

  useEffect(() => {
    let isActive = true;

    async function loadProjectData() {
      if (!projectId) {
        setError(
          "Project information is missing. Please return and upload a house image."
        );
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [materialResponse, regionResponse, versionResponse] =
          await Promise.all([
            api.get("/api/materials/"),
            api.get(`/api/projects/${projectId}/regions`),
            api.get(`/api/projects/${projectId}/design-versions`),
          ]);

        if (!isActive) return;

        const loadedMaterials = materialResponse.data.materials || [];
        const confirmedRegions = (regionResponse.data.regions || []).filter(
          (region) => region.is_confirmed
        );
        let loadedVersions = versionResponse.data.versions || [];

        if (confirmedRegions.length === 0) {
          throw new Error(
            "No confirmed building regions were found. Please return to Regions & Measurements and confirm your regions first."
          );
        }

        if (loadedVersions.length === 0) {
          const createdVersion = await api.post(
            `/api/projects/${projectId}/design-versions`,
            { name: "Design 1" }
          );

          if (!isActive) return;
          loadedVersions = [createdVersion.data];
        }

        // Prefer the version with the most recently updated saved estimate.
        const estimateResponses = await Promise.allSettled(
          loadedVersions.map((version) =>
            api.get(
              `/api/projects/${projectId}/design-versions/${version.design_version_id}/estimation`
            )
          )
        );

        if (!isActive) return;

        const savedEstimates = [];

        estimateResponses.forEach((result, index) => {
          if (result.status === "fulfilled") {
            savedEstimates.push({
              version: loadedVersions[index],
              estimate: result.value.data,
            });
          } else if (result.reason?.response?.status !== 404) {
            throw result.reason;
          }
        });

        savedEstimates.sort((a, b) => {
          const dateA = new Date(
            a.estimate.updated_at || a.estimate.created_at || 0
          ).getTime();
          const dateB = new Date(
            b.estimate.updated_at || b.estimate.created_at || 0
          ).getTime();
          return dateB - dateA;
        });

        const latestEstimatedVersion =
          savedEstimates.length > 0 ? savedEstimates[0].version : null;

        const newestVersion = [...loadedVersions].sort(
          (a, b) => b.version_number - a.version_number
        )[0];

        const defaultVersion = latestEstimatedVersion || newestVersion;

        setMaterials(loadedMaterials);
        setRegions(confirmedRegions);
        setVersions(loadedVersions);

        setSelectedRegionId((previousId) => {
          if (
            previousId &&
            confirmedRegions.some((region) => region.region_id === previousId)
          ) {
            return previousId;
          }
          return confirmedRegions[0].region_id;
        });

        setSelectedVersionId((previousId) => {
          if (
            previousId &&
            loadedVersions.some(
              (version) => version.design_version_id === previousId
            )
          ) {
            return previousId;
          }
          return defaultVersion.design_version_id;
        });
      } catch (loadError) {
        if (isActive) {
          setError(
            getErrorMessage(
              loadError,
              "Unable to load project materials and regions."
            )
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    loadProjectData();

    return () => {
      isActive = false;
    };
  }, [projectId, retryCount]);

  useEffect(() => {
    let isActive = true;

    async function loadRegionAssignments() {
      if (!projectId || !selectedRegionId || !selectedVersionId) {
        return;
      }

      setAssignmentLoading(true);
      setAssignmentError("");
      setSuccessMessage("");

      try {
        const [categoryResponse, assignmentResponse] = await Promise.all([
          api.get(
            `/api/projects/${projectId}/regions/${selectedRegionId}/suitable-material-categories`
          ),
          api.get(
            `/api/projects/${projectId}/design-versions/${selectedVersionId}/assignments`
          ),
        ]);

        if (!isActive) return;

        setSuitableCategories(categoryResponse.data.suitable_categories || []);
        setAssignments(assignmentResponse.data.assignments || []);
      } catch (loadError) {
        if (isActive) {
          setSuitableCategories([]);
          setAssignments([]);
          setAssignmentError(
            getErrorMessage(
              loadError,
              "Unable to load suitable materials or saved assignments."
            )
          );
        }
      } finally {
        if (isActive) {
          setAssignmentLoading(false);
        }
      }
    }

    loadRegionAssignments();

    return () => {
      isActive = false;
    };
  }, [projectId, selectedRegionId, selectedVersionId]);

  const suitableMaterials = useMemo(() => {
    return materials.filter((material) =>
      suitableCategories.includes(material.category)
    );
  }, [materials, suitableCategories]);

  const categoryOptions = useMemo(() => {
    return ["All Suitable", ...suitableCategories];
  }, [suitableCategories]);

  const filteredMaterials = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return suitableMaterials.filter((material) => {
      const matchesCategory =
        activeCategory === "All Suitable" ||
        material.category === activeCategory;

      const matchesSearch =
        !query ||
        (material.name || "").toLowerCase().includes(query) ||
        (material.description || "").toLowerCase().includes(query) ||
        (material.category || "").toLowerCase().includes(query) ||
        (material.material_id || "").toLowerCase().includes(query);

      return matchesCategory && matchesSearch;
    });
  }, [suitableMaterials, activeCategory, searchQuery]);

  const openVersionModal = () => {
    setNewVersionName("");
    setVersionModalError("");
    setShowVersionModal(true);
  };

  const closeVersionModal = () => {
    if (versionSaving) return;
    setShowVersionModal(false);
    setNewVersionName("");
    setVersionModalError("");
  };

  const handleCreateVersion = async (event) => {
    event.preventDefault();

    const name = newVersionName.trim();

    if (!name) {
      setVersionModalError("Please enter a design version name.");
      return;
    }

    if (versionSaving) return;

    setVersionSaving(true);
    setVersionModalError("");
    setSuccessMessage("");

    try {
      const response = await api.post(
        `/api/projects/${projectId}/design-versions`,
        { name }
      );

      const createdVersion = response.data;

      setVersions((previousVersions) => [...previousVersions, createdVersion]);
      setSelectedVersionId(createdVersion.design_version_id);
      setShowVersionModal(false);
      setNewVersionName("");
      const msg = `Created design version "${createdVersion.name}".`;
      setSuccessMessage(msg);
      onNotify?.(msg, "success");
    } catch (createError) {
      setVersionModalError(
        getErrorMessage(createError, "Unable to create a new design version.")
      );
    } finally {
      setVersionSaving(false);
    }
  };

  const handleAssignMaterial = async (material) => {
    if (
      !projectId ||
      !selectedRegionId ||
      !selectedVersionId ||
      savingMaterialId
    ) {
      return;
    }

    setSavingMaterialId(material.material_id);
    setAssignmentError("");
    setSuccessMessage("");

    try {
      await api.put(
        `/api/projects/${projectId}/design-versions/${selectedVersionId}/regions/${selectedRegionId}/material`,
        { material_id: material.material_id }
      );

      const response = await api.get(
        `/api/projects/${projectId}/design-versions/${selectedVersionId}/assignments`
      );

      setAssignments(response.data.assignments || []);

      const actionWord = currentAssignment ? "updated" : "assigned";
      const msg = `${material.name} ${actionWord} for ${selectedRegionId}.`;
      setSuccessMessage(msg);
      onNotify?.(msg, "success");
    } catch (saveError) {
      const errMsg = getErrorMessage(
        saveError,
        "Unable to save this material assignment."
      );
      setAssignmentError(errMsg);
      onNotify?.(errMsg, "danger");
    } finally {
      setSavingMaterialId("");
    }
  };

  const handleRegionChange = (regionId) => {
    setSelectedRegionId(regionId);
    setActiveCategory("All Suitable");
    setSearchQuery("");
    setAssignmentError("");
    setSuccessMessage("");
  };

  const handleVersionChange = (versionId) => {
    setSelectedVersionId(versionId);
    setAssignmentError("");
    setSuccessMessage("");
  };

  const handleContinue = () => {
    if (!selectedVersionId || !selectedVersion) return;
    onContinue(selectedVersionId);
  };

  const assignedRegionsCount = useMemo(() => {
    return regions.filter((r) => Boolean(assignmentsByRegion[r.region_id]))
      .length;
  }, [regions, assignmentsByRegion]);

  return (
    <main className="page-shell material-page">
      <header className="screen-header material-header">
        <div>
          <span className="eyebrow">Step 3 of 6</span>
          <h1>Material Selection</h1>
          <p>
            Select a confirmed building region, browse suitable exterior
            materials, and save assignments into separate design versions.
          </p>
        </div>

        {!loading && !error && (
          <StatusBadge
            label={`${assignedRegionsCount} / ${regions.length} regions assigned`}
            tone={assignedRegionsCount > 0 ? "success" : "warning"}
            dot
          />
        )}
      </header>

      {loading && (
        <div className="surface-card material-loading">
          <div className="spinner spinner--lg" aria-hidden="true" />
          <p>Loading project regions, design versions, and material catalogue...</p>
        </div>
      )}

      {!loading && error && (
        <EmptyState
          tone="danger"
          icon={<IconAlertTriangle size={22} />}
          title="Unable to load material selection"
          description={error}
          action={
            <div className="material-error-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onBack}
              >
                <IconArrowLeft size={15} />
                <span>Back to Regions</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setRetryCount((count) => count + 1)}
              >
                <IconRefresh size={15} />
                <span>Try Again</span>
              </button>
            </div>
          }
        />
      )}

      {!loading && !error && (
        <>
          {/* Design Configuration Panel */}
          <section
            className="surface-card material-config-card"
            aria-label="Design configuration"
          >
            <div className="material-config-grid">
              <div className="form-field">
                <label htmlFor="material-region-select">Building Region</label>
                <select
                  id="material-region-select"
                  className="select-control"
                  value={selectedRegionId}
                  onChange={(event) => handleRegionChange(event.target.value)}
                >
                  {regions.map((region) => {
                    const hasAssigned = Boolean(
                      assignmentsByRegion[region.region_id]
                    );
                    return (
                      <option key={region.region_id} value={region.region_id}>
                        {region.region_id} — {region.region_type}
                        {hasAssigned ? " (Assigned)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="material-version-select">Design Version</label>
                <div className="material-version-row">
                  <select
                    id="material-version-select"
                    className="select-control"
                    value={selectedVersionId}
                    onChange={(event) => handleVersionChange(event.target.value)}
                  >
                    {versions.map((version) => (
                      <option
                        key={version.design_version_id}
                        value={version.design_version_id}
                      >
                        {version.name} (v{version.version_number})
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="btn btn-secondary material-new-version-btn"
                    onClick={openVersionModal}
                  >
                    <IconPlus size={15} />
                    <span>New Version</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick region switcher chips */}
            <div
              className="material-region-chips"
              role="group"
              aria-label="Quick select building region"
            >
              {regions.map((region) => {
                const isActive = region.region_id === selectedRegionId;
                const assigned = assignmentsByRegion[region.region_id];

                return (
                  <button
                    key={region.region_id}
                    type="button"
                    className={`region-chip ${isActive ? "is-active" : ""} ${
                      assigned ? "is-assigned" : ""
                    }`}
                    onClick={() => handleRegionChange(region.region_id)}
                    aria-pressed={isActive}
                  >
                    <span className="region-chip__id">{region.region_id}</span>
                    <span className="region-chip__type">
                      {region.region_type}
                    </span>
                    {assigned && (
                      <IconCheck size={13} className="region-chip__check" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Current Assignment Banner */}
          <section
            className="surface-card material-assignment-card"
            aria-labelledby="current-assignment-heading"
          >
            <div className="material-card-head">
              <div>
                <h2 id="current-assignment-heading">
                  Active Assignment
                </h2>
                {selectedRegion && selectedVersion && (
                  <p>
                    {selectedRegion.region_id} — {selectedRegion.region_type} ·{" "}
                    {selectedVersion.name} (v{selectedVersion.version_number})
                  </p>
                )}
              </div>
              {currentAssignment ? (
                <StatusBadge label="Assigned" tone="success" dot />
              ) : (
                <StatusBadge label="Unassigned" tone="neutral" />
              )}
            </div>

            <div className="material-assignment-body">
              {assignmentLoading ? (
                <div className="material-inline-loading">
                  <div className="spinner" aria-hidden="true" />
                  <span>Loading saved assignment...</span>
                </div>
              ) : assignmentError ? (
                <div className="callout callout--danger" role="alert">
                  <IconAlertCircle size={16} />
                  <span>{assignmentError}</span>
                </div>
              ) : currentAssignment ? (
                <div className="material-snapshot-layout">
                  <div className="material-snapshot-identity">
                    <div
                      className={`material-swatch-mini texture-${currentAssignment.texture_preview_snapshot}`}
                      aria-hidden="true"
                    />
                    <div>
                      <span className="material-category-tag">
                        {currentAssignment.category_snapshot}
                      </span>
                      <h3>{currentAssignment.material_name_snapshot}</h3>
                      <p>Unit: {currentAssignment.unit_snapshot}</p>
                    </div>
                  </div>

                  <dl className="material-snapshot-specs">
                    <div>
                      <dt>Material Rate</dt>
                      <dd className="tabular-nums">
                        {formatCurrency(currentAssignment.material_rate_snapshot)}
                        <small> / {currentAssignment.unit_snapshot}</small>
                      </dd>
                    </div>
                    <div>
                      <dt>Labour Rate</dt>
                      <dd className="tabular-nums">
                        {formatCurrency(currentAssignment.labour_rate_snapshot)}
                        <small> / {currentAssignment.unit_snapshot}</small>
                      </dd>
                    </div>
                    <div>
                      <dt>Coverage</dt>
                      <dd className="tabular-nums">
                        {currentAssignment.coverage_per_unit_snapshot !== null
                          ? `${currentAssignment.coverage_per_unit_snapshot} sq ft`
                          : "N/A"}
                      </dd>
                    </div>
                    <div>
                      <dt>Wastage</dt>
                      <dd className="tabular-nums">
                        {currentAssignment.wastage_percentage_snapshot}%
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <p className="material-unassigned-note">
                  No material is assigned to{" "}
                  <strong>{selectedRegion?.region_id}</strong> in{" "}
                  <strong>{selectedVersion?.name}</strong> yet. Choose a
                  material from the catalogue below.
                </p>
              )}
            </div>
          </section>

          {successMessage && (
            <div className="callout callout--success" role="status">
              <IconCheckCircle size={16} />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Suitable Material Catalogue */}
          <section className="material-catalogue" aria-labelledby="catalogue-heading">
            <div className="material-catalogue-toolbar">
              <div className="material-catalogue-title">
                <h2 id="catalogue-heading">Suitable Material Catalogue</h2>
                <span className="material-count-pill tabular-nums">
                  {filteredMaterials.length}
                </span>
              </div>

              <div className="material-search">
                <IconSearch size={15} className="material-search__icon" />
                <label htmlFor="material-search-input" className="sr-only">
                  Search materials
                </label>
                <input
                  id="material-search-input"
                  type="search"
                  className="input-control material-search__input"
                  placeholder="Search materials..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="material-search__clear"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear material search"
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>
            </div>

            {suitableCategories.length > 0 && (
              <div
                className="material-category-bar"
                role="group"
                aria-label="Filter suitable material categories"
              >
                {categoryOptions.map((category) => {
                  const isActive = activeCategory === category;
                  const count =
                    category === "All Suitable"
                      ? suitableMaterials.length
                      : suitableMaterials.filter(
                          (item) => item.category === category
                        ).length;

                  return (
                    <button
                      key={category}
                      type="button"
                      className={`filter-pill ${isActive ? "is-active" : ""}`}
                      onClick={() => setActiveCategory(category)}
                      aria-pressed={isActive}
                    >
                      <span>{category}</span>
                      <span className="filter-pill__count tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="callout callout--info material-rate-callout">
              <IconInfo size={16} />
              <span>
                All rates shown are illustrative sample rates in INR, not
                verified market quotations. Saved assignments preserve the exact
                rate and coverage snapshot chosen at assignment time.
              </span>
            </div>

            {selectedRegion &&
              !assignmentLoading &&
              !assignmentError &&
              suitableCategories.length === 0 && (
                <EmptyState
                  icon={<IconLayers size={22} />}
                  title="No suitable material categories"
                  description={`Material selection is not currently supported for the region type "${selectedRegion.region_type}". Select a wall, balcony, pillar, parapet wall, gate area, or roof edge.`}
                />
              )}

            {!assignmentLoading &&
              !assignmentError &&
              suitableCategories.length > 0 &&
              filteredMaterials.length === 0 && (
                <EmptyState
                  icon={<IconSearch size={20} />}
                  title="No matching materials"
                  description="No suitable materials match your current search or category filter."
                  action={
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setSearchQuery("");
                        setActiveCategory("All Suitable");
                      }}
                    >
                      Clear Filters
                    </button>
                  }
                />
              )}

            {!assignmentLoading &&
              !assignmentError &&
              filteredMaterials.length > 0 && (
                <div className="material-grid">
                  {filteredMaterials.map((material) => {
                    const isCurrent =
                      currentAssignment?.material_id === material.material_id;
                    const isSavingThis =
                      savingMaterialId === material.material_id;

                    return (
                      <article
                        className={`surface-card material-card ${
                          isCurrent ? "is-selected" : ""
                        }`}
                        key={material.material_id}
                      >
                        <div
                          className={`material-texture texture-${material.texture_preview}`}
                          role="img"
                          aria-label={`${material.name} texture preview`}
                        >
                          {isCurrent && (
                            <span className="material-texture__assigned">
                              <IconCheck size={12} />
                              <span>Assigned</span>
                            </span>
                          )}
                          <span className="material-texture__label">
                            Sample Texture
                          </span>
                        </div>

                        <div className="material-card__body">
                          <div className="material-card__top">
                            <span className="material-category-tag">
                              {material.category}
                            </span>
                            <span className="material-id-chip mono">
                              {material.material_id}
                            </span>
                          </div>

                          <h3>{material.name}</h3>
                          <p className="material-description">
                            {material.description}
                          </p>

                          <dl className="material-specs">
                            <div>
                              <dt>Unit</dt>
                              <dd>{material.unit}</dd>
                            </div>
                            <div>
                              <dt>Coverage / Unit</dt>
                              <dd className="tabular-nums">
                                {material.coverage_per_unit !== null
                                  ? `${material.coverage_per_unit} sq ft`
                                  : "N/A"}
                              </dd>
                            </div>
                            <div>
                              <dt>Wastage</dt>
                              <dd className="tabular-nums">
                                {material.wastage_percentage}%
                              </dd>
                            </div>
                          </dl>

                          <dl className="material-pricing">
                            <div>
                              <dt>Material Rate</dt>
                              <dd className="tabular-nums">
                                <strong>
                                  {formatCurrency(material.material_rate)}
                                </strong>
                                <small>per {material.unit}</small>
                              </dd>
                            </div>
                            <div>
                              <dt>Labour Rate</dt>
                              <dd className="tabular-nums">
                                <strong>
                                  {formatCurrency(material.labour_rate)}
                                </strong>
                                <small>per {material.unit}</small>
                              </dd>
                            </div>
                          </dl>

                          <button
                            type="button"
                            className={`btn material-assign-btn ${
                              isCurrent
                                ? "btn-secondary is-assigned"
                                : currentAssignment
                                  ? "btn-dark"
                                  : "btn-primary"
                            }`}
                            onClick={() => handleAssignMaterial(material)}
                            disabled={
                              assignmentLoading ||
                              Boolean(savingMaterialId) ||
                              isCurrent
                            }
                          >
                            {isSavingThis ? (
                              <>
                                <span className="spinner" aria-hidden="true" />
                                <span>Saving...</span>
                              </>
                            ) : isCurrent ? (
                              <>
                                <IconCheck size={15} />
                                <span>Currently Assigned</span>
                              </>
                            ) : currentAssignment ? (
                              "Replace Material"
                            ) : (
                              "Assign Material"
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
          </section>

          <footer className="material-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBack}
            >
              <IconArrowLeft size={15} />
              <span>Back to Regions</span>
            </button>

            <div className="material-footer__right">
              {assignedRegionsCount === 0 && (
                <span className="material-footer__hint">
                  Assign at least one material to generate a preview.
                </span>
              )}
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={handleContinue}
                disabled={
                  assignmentLoading ||
                  Boolean(assignmentError) ||
                  !selectedVersionId ||
                  !selectedVersion
                }
              >
                <span>Continue to Preview</span>
                <IconArrowRight size={16} />
              </button>
            </div>
          </footer>
        </>
      )}

      <Modal
        isOpen={showVersionModal}
        title="Create design version"
        description="Save an alternate set of exterior material assignments without overwriting existing versions."
        onClose={closeVersionModal}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeVersionModal}
              disabled={versionSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-version-form"
              className="btn btn-primary"
              disabled={versionSaving || !newVersionName.trim()}
            >
              {versionSaving ? "Creating..." : "Create Version"}
            </button>
          </>
        }
      >
        <form id="create-version-form" onSubmit={handleCreateVersion}>
          <div className="form-field">
            <label htmlFor="new-design-version-name">Version Name</label>
            <input
              id="new-design-version-name"
              type="text"
              className="input-control"
              value={newVersionName}
              onChange={(event) => {
                setNewVersionName(event.target.value);
                if (versionModalError) setVersionModalError("");
              }}
              placeholder="e.g. Modern Stone Facade"
              maxLength={100}
              disabled={versionSaving}
            />
          </div>

          {versionModalError && (
            <div className="callout callout--danger modal-error" role="alert">
              <IconAlertCircle size={15} />
              <span>{versionModalError}</span>
            </div>
          )}
        </form>
      </Modal>
    </main>
  );
}

export default MaterialSelection;
