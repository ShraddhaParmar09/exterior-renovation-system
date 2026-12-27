import { useEffect, useState } from "react";
import api from "../services/api";
import "./Estimation.css";

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined) {
    return "—";
  }

  return Number(value).toFixed(digits);
}

function getErrorMessage(error, fallback) {
  return (
    error.response?.data?.detail ||
    error.message ||
    fallback
  );
}

function getInitialSettings(assignments) {
  const initialSettings = {};

  assignments.forEach((assignment) => {
    initialSettings[assignment.region_id] = {
      coverage_per_unit:
        assignment.coverage_per_unit_snapshot ?? "",
      wastage_percentage:
        assignment.wastage_percentage_snapshot ?? 10,
      coats: 1,
      tile_width_ft: "",
      tile_height_ft: "",
      railing_allowance_ft: 0,
    };
  });

  return initialSettings;
}

function toNumberOrNull(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function Estimation({
  onBack,
  onContinue,
  uploadedProject,
  designVersionId,
}) {
  const projectId = uploadedProject?.project_id;

  const [assignments, setAssignments] = useState([]);
  const [settings, setSettings] = useState({});
  const [estimation, setEstimation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;

    async function loadEstimationData() {
      if (!projectId || !designVersionId) {
        setError(
          "Project or design version information is missing. Please return to Material Selection."
        );
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const assignmentResponse = await api.get(
          `/api/projects/${projectId}/design-versions/${designVersionId}/assignments`
        );

        if (!isActive) return;

        const loadedAssignments =
          assignmentResponse.data.assignments || [];

        setAssignments(loadedAssignments);
        setSettings(getInitialSettings(loadedAssignments));

        const estimationResponse = await api.post(
          `/api/projects/${projectId}/design-versions/${designVersionId}/estimation`,
          {
            settings: [],
          }
        );

        if (!isActive) return;

        setEstimation(estimationResponse.data);
      } catch (loadError) {
        if (isActive) {
          setError(
            getErrorMessage(
              loadError,
              "Unable to load renovation estimation."
            )
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    loadEstimationData();

    return () => {
      isActive = false;
    };
  }, [projectId, designVersionId]);

  const handleSettingChange = (regionId, field, value) => {
    setSettings((previousSettings) => ({
      ...previousSettings,
      [regionId]: {
        ...previousSettings[regionId],
        [field]: value,
      },
    }));
  };

  const handleCalculate = async () => {
    if (!projectId || !designVersionId || calculating) {
      return;
    }

    setCalculating(true);
    setError("");

    try {
      const payloadSettings = assignments.map((assignment) => {
        const regionSettings =
          settings[assignment.region_id] || {};

        return {
          region_id: assignment.region_id,
          coverage_per_unit: toNumberOrNull(
            regionSettings.coverage_per_unit
          ),
          wastage_percentage: toNumberOrNull(
            regionSettings.wastage_percentage
          ),
          coats: toNumberOrNull(regionSettings.coats) ?? 1,
          tile_width_ft: toNumberOrNull(
            regionSettings.tile_width_ft
          ),
          tile_height_ft: toNumberOrNull(
            regionSettings.tile_height_ft
          ),
          railing_allowance_ft: toNumberOrNull(
            regionSettings.railing_allowance_ft
          ) ?? 0,
        };
      });

      const response = await api.post(
        `/api/projects/${projectId}/design-versions/${designVersionId}/estimation`,
        {
          settings: payloadSettings,
        }
      );

      setEstimation(response.data);
    } catch (calculationError) {
      setError(
        getErrorMessage(
          calculationError,
          "Unable to calculate material quantities and costs."
        )
      );
    } finally {
      setCalculating(false);
    }
  };

  const handleContinue = () => {
    if (!estimation || calculating) return;

    onContinue(estimation);
  };

  const getResult = (regionId) => {
    return estimation?.results?.find(
      (result) => result.region_id === regionId
    );
  };

  if (loading) {
    return (
      <main className="screen-container estimation-screen">
        <div className="estimation-status">
          <p>Loading material assignments and measurements...</p>
        </div>
      </main>
    );
  }

  if (error && !estimation) {
    return (
      <main className="screen-container estimation-screen">
        <header className="screen-header">
          <button onClick={onBack}>← Back</button>
          <p className="eyebrow">STEP 09</p>
          <h1>Renovation Cost Estimation</h1>
        </header>

        <div className="estimation-status estimation-error">
          <h3>Unable to load estimation</h3>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>
            Reload Page
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="screen-container estimation-screen">
      <header className="screen-header estimation-header">
        <button onClick={onBack}>← Back</button>

        <p className="eyebrow">STEP 09</p>

        <h1>Renovation Cost Estimation</h1>

        <p>
          Configure material coverage, wastage and quantity settings.
          Review the calculated material requirements and renovation costs.
        </p>

        {estimation && (
          <p className="estimation-version-label">
            Design: <strong>{estimation.design_version_name}</strong>
          </p>
        )}
      </header>

      {assignments.length === 0 ? (
        <section className="estimation-status">
          <h2>No Material Assignments</h2>
          <p>
            No materials have been assigned to this design version.
            Return to Material Selection and assign materials first.
          </p>
        </section>
      ) : (
        <>
          <section className="estimation-section">
            <div className="estimation-section-heading">
              <div>
                <h2>Material Quantity Configuration</h2>
                <p>
                  Adjust the calculation settings for each assigned material.
                </p>
              </div>
            </div>

            <div className="estimation-config-list">
              {assignments.map((assignment) => {
                const regionSettings =
                  settings[assignment.region_id] || {};

                const category = (
                  assignment.category_snapshot || ""
                ).toLowerCase();

                const isPaint = category.includes("paint");
                const isTile = category.includes("tile");
                const isRailing =
                  assignment.unit_snapshot === "running ft";

                const result = getResult(assignment.region_id);

                return (
                  <article
                    className="estimation-material-card"
                    key={assignment.assignment_id}
                  >
                    <div className="estimation-material-heading">
                      <div>
                        <span className="estimation-region-label">
                          {assignment.region_id}
                        </span>

                        <h3>{assignment.material_name_snapshot}</h3>

                        <p>
                          {assignment.category_snapshot} ·{" "}
                          {assignment.region_id}
                        </p>
                      </div>

                      {result && (
                        <span
                          className={`estimation-status-label ${
                            result.status === "calculated"
                              ? "status-success"
                              : "status-warning"
                          }`}
                        >
                          {result.status.replaceAll("_", " ")}
                        </span>
                      )}
                    </div>

                    <div className="estimation-input-grid">
                      {!isRailing && (
                        <div className="estimation-field">
                          <label>
                            Coverage (sq ft per unit)
                          </label>

                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={regionSettings.coverage_per_unit}
                            onChange={(event) =>
                              handleSettingChange(
                                assignment.region_id,
                                "coverage_per_unit",
                                event.target.value
                              )
                            }
                            placeholder="Enter coverage"
                          />
                        </div>
                      )}

                      <div className="estimation-field">
                        <label>Wastage (%)</label>

                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={regionSettings.wastage_percentage}
                          onChange={(event) =>
                            handleSettingChange(
                              assignment.region_id,
                              "wastage_percentage",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      {isPaint && (
                        <div className="estimation-field">
                          <label>Number of Coats</label>

                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={regionSettings.coats}
                            onChange={(event) =>
                              handleSettingChange(
                                assignment.region_id,
                                "coats",
                                event.target.value
                              )
                            }
                          />
                        </div>
                      )}

                      {isTile && (
                        <>
                          <div className="estimation-field">
                            <label>Tile Width (ft)</label>

                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={regionSettings.tile_width_ft}
                              onChange={(event) =>
                                handleSettingChange(
                                  assignment.region_id,
                                  "tile_width_ft",
                                  event.target.value
                                )
                              }
                              placeholder="e.g. 2"
                            />
                          </div>

                          <div className="estimation-field">
                            <label>Tile Height (ft)</label>

                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={regionSettings.tile_height_ft}
                              onChange={(event) =>
                                handleSettingChange(
                                  assignment.region_id,
                                  "tile_height_ft",
                                  event.target.value
                                )
                              }
                              placeholder="e.g. 2"
                            />
                          </div>
                        </>
                      )}

                      {isRailing && (
                        <div className="estimation-field">
                          <label>Additional Allowance (ft)</label>

                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={regionSettings.railing_allowance_ft}
                            onChange={(event) =>
                              handleSettingChange(
                                assignment.region_id,
                                "railing_allowance_ft",
                                event.target.value
                              )
                            }
                          />
                        </div>
                      )}
                    </div>

                    {isTile && (
                      <p className="estimation-field-note">
                        Tile quantity is calculated in pieces. Cost is
                        calculated using the equivalent square-foot area.
                      </p>
                    )}

                    {isRailing && (
                      <p className="estimation-field-note">
                        The additional allowance is added to measured railing
                        length before wastage is calculated.
                      </p>
                    )}

                    {result?.message && (
                      <p className="estimation-result-message">
                        {result.message}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="estimation-calculate-actions">
              <button
                className="estimation-calculate-button"
                onClick={handleCalculate}
                disabled={calculating}
              >
                {calculating
                  ? "Calculating..."
                  : "Calculate Material Quantities"}
              </button>
            </div>

            {error && (
              <p className="estimation-error-message" role="alert">
                {error}
              </p>
            )}
          </section>

          {estimation && (
            <>
              <section className="estimation-section">
                <h2>Surface Area Summary</h2>

                <div className="estimation-summary-grid">
                  <div className="estimation-summary-card">
                    <span>Gross Wall Area</span>
                    <strong>
                      {formatNumber(
                        estimation.area_summary?.gross_wall_area_sq_ft
                      )}{" "}
                      sq ft
                    </strong>
                  </div>

                  <div className="estimation-summary-card">
                    <span>Openings Deduction</span>
                    <strong>
                      {formatNumber(
                        estimation.area_summary?.opening_area_sq_ft
                      )}{" "}
                      sq ft
                    </strong>
                  </div>

                  <div className="estimation-summary-card">
                    <span>Net Paintable Wall Area</span>
                    <strong>
                      {formatNumber(
                        estimation.area_summary?.net_paintable_area_sq_ft
                      )}{" "}
                      sq ft
                    </strong>
                  </div>
                </div>
              </section>

              <section className="estimation-section">
                <h2>Material Quantity Breakdown</h2>

                <div className="estimation-results-list">
                  {estimation.results.map((result) => (
                    <article
                      className="estimation-result-card"
                      key={result.assignment_id}
                    >
                      <div className="estimation-result-heading">
                        <div>
                          <span>{result.region_id}</span>
                          <h3>{result.material_name}</h3>
                          <p>{result.category}</p>
                        </div>

                        <span
                          className={`estimation-status-label ${
                            result.status === "calculated"
                              ? "status-success"
                              : "status-warning"
                          }`}
                        >
                          {result.status.replaceAll("_", " ")}
                        </span>
                      </div>

                      {result.status === "calculated" ? (
                        <>
                          <div className="estimation-quantity-grid">
                            <div>
                              <span>Base Quantity</span>
                              <strong>
                                {formatNumber(result.base_quantity)}{" "}
                                {result.unit}
                              </strong>
                            </div>

                            <div>
                              <span>Wastage Quantity</span>
                              <strong>
                                {formatNumber(result.wastage_quantity)}{" "}
                                {result.unit}
                              </strong>
                            </div>

                            {Number(result.allowance_quantity) > 0 && (
                              <div>
                                <span>Allowance</span>
                                <strong>
                                  {formatNumber(
                                    result.allowance_quantity
                                  )}{" "}
                                  {result.unit}
                                </strong>
                              </div>
                            )}

                            <div className="estimation-final-quantity">
                              <span>Final Required Quantity</span>
                              <strong>
                                {formatNumber(result.final_quantity)}{" "}
                                {result.unit}
                              </strong>
                            </div>
                          </div>

                          <p className="estimation-method">
                            Calculation: {result.calculation_method}
                          </p>

                          <div className="estimation-cost-grid">
                            <div>
                              <span>Material Cost</span>
                              <strong>
                                {formatCurrency(result.material_cost)}
                              </strong>
                            </div>

                            <div>
                              <span>Labour Cost</span>
                              <strong>
                                {formatCurrency(result.labour_cost)}
                              </strong>
                            </div>

                            <div>
                              <span>Total Cost</span>
                              <strong>
                                {formatCurrency(result.total_cost)}
                              </strong>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="estimation-result-message">
                          {result.message ||
                            "This assignment could not be calculated."}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              <section className="estimation-section">
                <h2>Renovation Cost Summary</h2>

                <div className="estimation-total-grid">
                  <div className="estimation-total-card">
                    <span>Total Material Cost</span>
                    <strong>
                      {formatCurrency(estimation.total_material_cost)}
                    </strong>
                  </div>

                  <div className="estimation-total-card">
                    <span>Total Labour Cost</span>
                    <strong>
                      {formatCurrency(estimation.total_labour_cost)}
                    </strong>
                  </div>

                  <div className="estimation-total-card estimation-grand-total">
                    <span>Grand Total</span>
                    <strong>
                      {formatCurrency(estimation.grand_total)}
                    </strong>
                  </div>
                </div>

                <p className="estimation-disclaimer">
                  {estimation.notice}
                </p>
              </section>
            </>
          )}
        </>
      )}

      <footer className="estimation-footer">
        <button
          onClick={handleContinue}
          disabled={!estimation || calculating}
        >
          Continue to Final Report →
        </button>
      </footer>
    </main>
  );
}

export default Estimation;