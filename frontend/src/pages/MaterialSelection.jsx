
import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import "./MaterialSelection.css";

const CATEGORIES = [
  "All Materials",
  "Paint",
  "Stone Cladding",
  "Tiles",
  "Texture Finish",
  "Glass Railing",
  "Metal Railing",
  "Panels",
];

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function getErrorMessage(error, fallback) {
  return (
    error.response?.data?.detail ||
    error.message ||
    fallback
  );
}

function MaterialSelection({ onBack, onContinue, uploadedProject }) {
  const projectId = uploadedProject?.project_id;

  const [materials, setMaterials] = useState([]);
  const [regions, setRegions] = useState([]);
  const [versions, setVersions] = useState([]);
  const [selectedRegionId, setSelectedRegionId] = useState("");
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [suitableCategories, setSuitableCategories] = useState([]);

  const [activeCategory, setActiveCategory] = useState("All Materials");
  const [newVersionName, setNewVersionName] = useState("");
  const [showVersionForm, setShowVersionForm] = useState(false);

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

  useEffect(() => {
    let isActive = true;

    async function loadProjectData() {
      if (!projectId) {
        setError("Project information is missing. Please return and upload a house image.");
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

        const confirmedRegions = (
          regionResponse.data.regions || []
        ).filter((region) => region.is_confirmed);

        let loadedVersions = versionResponse.data.versions || [];

        if (confirmedRegions.length === 0) {
          throw new Error(
            "No confirmed building regions were found. Please return to Region Identification and confirm your regions."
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

        // Find which design version has the most recently saved estimate.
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

        // Prefer the version whose estimate was most recently updated.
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
          savedEstimates.length > 0
            ? savedEstimates[0].version
            : null;

        // Versions are returned in ascending version_number order.
        const newestVersion = [...loadedVersions].sort(
          (a, b) => b.version_number - a.version_number
        )[0];

        const defaultVersion =
          latestEstimatedVersion || newestVersion;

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
      setAssignments([]);
      setSuitableCategories([]);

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

        setSuitableCategories(
          categoryResponse.data.suitable_categories || []
        );

        setAssignments(
          assignmentResponse.data.assignments || []
        );
      } catch (loadError) {
        if (isActive) {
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

  const filteredMaterials = useMemo(() => {
    return materials.filter((material) => {
      const isSuitable = suitableCategories.includes(material.category);

      const matchesCategory =
        activeCategory === "All Materials" ||
        material.category === activeCategory;

      return isSuitable && matchesCategory;
    });
  }, [materials, suitableCategories, activeCategory]);

  const handleCreateVersion = async (event) => {
    event.preventDefault();

    const name = newVersionName.trim();

    if (!name || versionSaving) return;

    setVersionSaving(true);
    setError("");
    setSuccessMessage("");

    try {
      const response = await api.post(
        `/api/projects/${projectId}/design-versions`,
        { name }
      );

      const createdVersion = response.data;

      setVersions((previousVersions) => [
        ...previousVersions,
        createdVersion,
      ]);

      setSelectedVersionId(createdVersion.design_version_id);
      setNewVersionName("");
      setShowVersionForm(false);
      setSuccessMessage(`${createdVersion.name} created successfully.`);
    } catch (createError) {
      setError(
        getErrorMessage(
          createError,
          "Unable to create a new design version."
        )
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
        {
          material_id: material.material_id,
        }
      );

      const response = await api.get(
        `/api/projects/${projectId}/design-versions/${selectedVersionId}/assignments`
      );

      setAssignments(response.data.assignments || []);

      setSuccessMessage(
        `${material.name} ${currentAssignment ? "replaced" : "assigned"} successfully to ${selectedRegionId}.`
      );
    } catch (saveError) {
      setAssignmentError(
        getErrorMessage(
          saveError,
          "Unable to save this material assignment."
        )
      );
    } finally {
      setSavingMaterialId("");
    }
  };

  const handleRegionChange = (regionId) => {
    setSelectedRegionId(regionId);
    setActiveCategory("All Materials");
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

  return (
    <main className="screen-container material-screen">
      <header className="screen-header material-header">
        <button className="material-back-button" onClick={onBack}>
          ← Back
        </button>

        <p className="eyebrow">STEP 03</p>

        <h1>Material Selection</h1>

        <p>
          Select a building region, explore suitable exterior renovation
          materials, and save your material choices in separate design versions.
        </p>
      </header>

      {loading && (
        <div className="material-status">
          <p>Loading project, regions, and material catalogue...</p>
        </div>
      )}

      {!loading && error && (
        <div className="material-status material-error">
          <h3>Unable to load material selection</h3>
          <p>{error}</p>

          <button
            className="material-retry-button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Try Again
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="material-assignment-section">
            <div className="material-section-heading">
              <div>
                <h2>Design Configuration</h2>
                <p>
                  Choose a confirmed building region and the design version
                  you want to work on.
                </p>
              </div>
            </div>

            <div className="material-configuration-grid">
              <div className="material-config-field">
                <label htmlFor="material-region-select">
                  Building Region
                </label>

                <select
                  id="material-region-select"
                  value={selectedRegionId}
                  onChange={(event) =>
                    handleRegionChange(event.target.value)
                  }
                >
                  {regions.map((region) => (
                    <option
                      key={region.region_id}
                      value={region.region_id}
                    >
                      {region.region_id} - {region.region_type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="material-config-field">
                <label htmlFor="material-version-select">
                  Design Version
                </label>

                <select
                  id="material-version-select"
                  value={selectedVersionId}
                  onChange={(event) =>
                    handleVersionChange(event.target.value)
                  }
                >
                  {versions.map((version) => (
                    <option
                      key={version.design_version_id}
                      value={version.design_version_id}
                    >
                      {version.name} (Version {version.version_number})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="material-version-actions">
              {!showVersionForm ? (
                <button
                  type="button"
                  className="material-new-version-button"
                  onClick={() => setShowVersionForm(true)}
                >
                  + Create Design Version
                </button>
              ) : (
                <form
                  className="material-version-form"
                  onSubmit={handleCreateVersion}
                >
                  <label htmlFor="new-design-version-name">
                    New design version name
                  </label>

                  <input
                    id="new-design-version-name"
                    type="text"
                    value={newVersionName}
                    onChange={(event) =>
                      setNewVersionName(event.target.value)
                    }
                    placeholder="e.g. Modern Exterior"
                    maxLength={100}
                    required
                  />

                  <button
                    type="submit"
                    disabled={versionSaving || !newVersionName.trim()}
                  >
                    {versionSaving ? "Creating..." : "Create Version"}
                  </button>

                  <button
                    type="button"
                    className="material-cancel-button"
                    onClick={() => {
                      setShowVersionForm(false);
                      setNewVersionName("");
                    }}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            {selectedRegion && selectedVersion && (
              <div className="material-selection-summary">
                <p>
                  <strong>Selected region:</strong>{" "}
                  {selectedRegion.region_id} - {selectedRegion.region_type}
                </p>
                <p>
                  <strong>Active design:</strong>{" "}
                  {selectedVersion.name} (Version {selectedVersion.version_number})
                </p>
              </div>
            )}
          </section>

          <section className="material-assignment-section">
            <div className="material-section-heading">
              <div>
                <h2>Current Material Assignment</h2>
                <p>
                  The saved material for the selected region and design version.
                </p>
              </div>
            </div>

            {assignmentLoading && (
              <div className="material-status">
                <p>Loading saved assignments...</p>
              </div>
            )}

            {!assignmentLoading && assignmentError && (
              <div className="material-status material-error">
                <p>{assignmentError}</p>
              </div>
            )}

            {!assignmentLoading && !assignmentError && (
              <div className="material-current-assignment">
                {currentAssignment ? (
                  <>
                    <div>
                      <span className="material-assigned-label">
                        Currently assigned
                      </span>
                      <h3>{currentAssignment.material_name_snapshot}</h3>
                      <p>
                        {currentAssignment.category_snapshot} ·{" "}
                        {currentAssignment.unit_snapshot}
                      </p>
                    </div>

                    <div className="material-assignment-snapshot">
                      <div>
                        <span>Material rate</span>
                        <strong>
                          {formatCurrency(
                            currentAssignment.material_rate_snapshot
                          )}
                        </strong>
                        <small>
                          per {currentAssignment.unit_snapshot}
                        </small>
                      </div>

                      <div>
                        <span>Labour rate</span>
                        <strong>
                          {formatCurrency(
                            currentAssignment.labour_rate_snapshot
                          )}
                        </strong>
                        <small>
                          per {currentAssignment.unit_snapshot}
                        </small>
                      </div>

                      <div>
                        <span>Coverage per unit</span>
                        <strong>
                          {currentAssignment.coverage_per_unit_snapshot !== null
                            ? `${currentAssignment.coverage_per_unit_snapshot} sq ft`
                            : "Not applicable"}
                        </strong>
                      </div>

                      <div>
                        <span>Wastage</span>
                        <strong>
                          {currentAssignment.wastage_percentage_snapshot}%
                        </strong>
                      </div>
                    </div>
                  </>
                ) : (
                  <p>
                    No material has been assigned to this region in the
                    selected design version yet.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="material-section">
            <div className="material-section-heading">
              <div>
                <h2>Suitable Material Catalogue</h2>
                <p>
                  Materials displayed below are filtered according to the
                  selected building region.
                </p>
              </div>

              <span className="material-count">
                {filteredMaterials.length} materials
              </span>
            </div>

            <div className="material-category-list">
              {CATEGORIES.map((category) => (
                <button
                  key={category}
                  className={`material-category-button ${
                    activeCategory === category ? "active" : ""
                  }`}
                  onClick={() => setActiveCategory(category)}
                >
                  {category}
                </button>
              ))}
            </div>

            <p className="material-rate-notice">
              Note: All displayed rates are illustrative sample rates in INR.
              They are not verified current market quotations. Saved assignments
              retain the rates and coverage that were selected at the time of
              assignment.
            </p>

            {selectedRegion && suitableCategories.length === 0 && (
              <div className="material-status">
                <h3>No material categories available</h3>
                <p>
                  Material selection is not currently supported for the region
                  type "{selectedRegion.region_type}".
                </p>
              </div>
            )}

            {!assignmentLoading &&
              !assignmentError &&
              suitableCategories.length > 0 &&
              filteredMaterials.length === 0 && (
                <div className="material-status">
                  <p>No suitable materials found in this category.</p>
                </div>
              )}

            {!assignmentLoading &&
              !assignmentError &&
              filteredMaterials.length > 0 && (
                <div className="material-grid">
                  {filteredMaterials.map((material) => {
                    const isCurrentMaterial =
                      currentAssignment?.material_id === material.material_id;

                    return (
                      <article
                        className={`material-card ${
                          isCurrentMaterial ? "material-card-selected" : ""
                        }`}
                        key={material.material_id}
                      >
                        <div
                          className={`material-texture texture-${material.texture_preview}`}
                          role="img"
                          aria-label={`${material.name} texture preview`}
                        >
                          <span className="texture-label">
                            Texture Preview
                          </span>
                        </div>

                        <div className="material-card-content">
                          <span className="material-category-label">
                            {material.category}
                          </span>

                          <h3>{material.name}</h3>

                          <p className="material-description">
                            {material.description}
                          </p>

                          <div className="material-details">
                            <div>
                              <span>Unit</span>
                              <strong>{material.unit}</strong>
                            </div>

                            <div>
                              <span>Coverage per unit</span>
                              <strong>
                                {material.coverage_per_unit !== null
                                  ? `${material.coverage_per_unit} sq ft`
                                  : "Not applicable"}
                              </strong>
                            </div>

                            <div>
                              <span>Wastage</span>
                              <strong>
                                {material.wastage_percentage}%
                              </strong>
                            </div>
                          </div>

                          <div className="material-pricing">
                            <div>
                              <span>Material rate</span>
                              <strong>
                                {formatCurrency(material.material_rate)}
                              </strong>
                              <small>per {material.unit}</small>
                            </div>

                            <div>
                              <span>Labour rate</span>
                              <strong>
                                {formatCurrency(material.labour_rate)}
                              </strong>
                              <small>per {material.unit}</small>
                            </div>
                          </div>

                          <p className="material-id">
                            Material ID: {material.material_id}
                          </p>

                          <button
                            type="button"
                            className={`material-assign-button ${
                              isCurrentMaterial ? "assigned" : ""
                            }`}
                            onClick={() => handleAssignMaterial(material)}
                            disabled={
                              assignmentLoading ||
                              Boolean(savingMaterialId) ||
                              isCurrentMaterial
                            }
                          >
                            {savingMaterialId === material.material_id
                              ? "Saving..."
                              : isCurrentMaterial
                                ? "Currently Assigned"
                                : currentAssignment
                                  ? "Replace Material"
                                  : "Assign Material"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
          </section>

          {successMessage && (
            <p className="material-feedback material-success" role="status">
              {successMessage}
            </p>
          )}

          {assignmentError && (
            <p className="material-feedback material-feedback-error" role="alert">
              {assignmentError}
            </p>
          )}

          <footer className="material-footer">
            <button
              className="material-continue-button"
              onClick={handleContinue}
              disabled={
                assignmentLoading ||
                Boolean(assignmentError) ||
                !selectedVersionId ||
                !selectedVersion
              }
            >
              Continue →
            </button>
          </footer>
        </>
      )}
    </main>
  );
}

export default MaterialSelection;
