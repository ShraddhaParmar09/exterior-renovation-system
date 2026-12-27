
import { useCallback, useEffect, useRef, useState } from "react";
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

function getDefaultLabourMethod(assignment) {
  const category = (
    assignment.category_snapshot || ""
  ).toLowerCase();

  if (
    assignment.unit_snapshot === "running ft" ||
    category.includes("railing")
  ) {
    return "quantity";
  }

  return "area";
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
      material_rate:
        assignment.material_rate_snapshot ?? 0,
      labour_rate:
        assignment.labour_rate_snapshot ?? 0,
      labour_method: getDefaultLabourMethod(assignment),
    };
  });

  return initialSettings;
}

function restoreSavedSettings(assignments, savedEstimate) {
  const restoredSettings = getInitialSettings(assignments);

  // Prefer the exact settings saved by the latest POST request.
  if (
    Array.isArray(savedEstimate.settings) &&
    savedEstimate.settings.length > 0
  ) {
    savedEstimate.settings.forEach((savedSetting) => {
      if (!restoredSettings[savedSetting.region_id]) {
        return;
      }

      restoredSettings[savedSetting.region_id] = {
        ...restoredSettings[savedSetting.region_id],
        coverage_per_unit:
          savedSetting.coverage_per_unit ?? "",
        wastage_percentage:
          savedSetting.wastage_percentage ?? 10,
        coats: savedSetting.coats ?? 1,
        tile_width_ft: savedSetting.tile_width_ft ?? "",
        tile_height_ft: savedSetting.tile_height_ft ?? "",
        railing_allowance_ft:
          savedSetting.railing_allowance_ft ?? 0,
        material_rate: savedSetting.material_rate ?? 0,
        labour_rate: savedSetting.labour_rate ?? 0,
        labour_method: savedSetting.labour_method || "area",
      };
    });

    return restoredSettings;
  }

  // Older saved estimates may not contain settings.
  // Recover available values from the calculation results.
  (savedEstimate.result?.results || []).forEach((result) => {
    const regionId = result.region_id;

    if (!restoredSettings[regionId]) {
      return;
    }

    restoredSettings[regionId] = {
      ...restoredSettings[regionId],
      coverage_per_unit:
        result.coverage_per_unit ??
        restoredSettings[regionId].coverage_per_unit,
      wastage_percentage:
        result.wastage_percentage ??
        restoredSettings[regionId].wastage_percentage,
      coats:
        result.coats ??
        restoredSettings[regionId].coats,
      material_rate:
        result.material_rate ??
        restoredSettings[regionId].material_rate,
      labour_rate:
        result.labour_rate ??
        restoredSettings[regionId].labour_rate,
      labour_method:
        result.labour_method ||
        restoredSettings[regionId].labour_method,
    };
  });

  return restoredSettings;
}

function toNumberOrNull(value) {
  if (value === "" || value === null || value === undefined) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function buildPayloadSettings(assignments, settings) {
  return assignments.map((assignment) => {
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
      railing_allowance_ft:
        toNumberOrNull(
          regionSettings.railing_allowance_ft
        ) ?? 0,
      material_rate: toNumberOrNull(
        regionSettings.material_rate
      ),
      labour_rate: toNumberOrNull(
        regionSettings.labour_rate
      ),
      labour_method:
        regionSettings.labour_method || "area",
    };
  });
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
  const [settingsReady, setSettingsReady] = useState(false);
  const [error, setError] = useState("");

  // Prevent the automatic calculation effect from overwriting
  // a restored estimate immediately after loading it.
  const skipNextAutoCalculation = useRef(false);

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
      setSettingsReady(false);
      setAssignments([]);
      setSettings({});
      setEstimation(null);
      setError("");
      skipNextAutoCalculation.current = false;

      try {
        const assignmentResponse = await api.get(
          `/api/projects/${projectId}/design-versions/${designVersionId}/assignments`
        );

        if (!isActive) return;

        const loadedAssignments =
          assignmentResponse.data.assignments || [];

        setAssignments(loadedAssignments);

        const defaultSettings =
          getInitialSettings(loadedAssignments);

        if (loadedAssignments.length === 0) {
          setSettings(defaultSettings);
          setSettingsReady(true);
          return;
        }

        // Retrieve the saved estimate for this design version.
        try {
          const savedResponse = await api.get(
            `/api/projects/${projectId}/design-versions/${designVersionId}/estimation`
          );

          if (!isActive) return;

          const savedEstimate = savedResponse.data;

          setEstimation(savedEstimate.result || null);

          setSettings(
            restoreSavedSettings(
              loadedAssignments,
              savedEstimate
            )
          );

          // Keep the restored result until the user edits a setting.
          skipNextAutoCalculation.current = true;
        } catch (savedError) {
          if (!isActive) return;

          if (savedError.response?.status === 404) {
            // No saved estimate exists. Use defaults and allow
            // the existing automatic calculation workflow.
            setSettings(defaultSettings);
          } else {
            throw savedError;
          }
        }

        if (isActive) {
          setSettingsReady(true);
        }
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

  const calculateEstimation = useCallback(async () => {
    if (!projectId || !designVersionId || assignments.length === 0) {
      return;
    }

    setCalculating(true);
    setError("");

    try {
      const payloadSettings = buildPayloadSettings(
        assignments,
        settings
      );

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
  }, [projectId, designVersionId, assignments, settings]);

  // Automatically recalculate after the user pauses editing.
  useEffect(() => {
    if (
      !settingsReady ||
      loading ||
      assignments.length === 0
    ) {
      return undefined;
    }

    if (skipNextAutoCalculation.current) {
      skipNextAutoCalculation.current = false;
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      calculateEstimation();
    }, 700);

    return () => clearTimeout(timeoutId);
  }, [
    settings,
    settingsReady,
    loading,
    assignments,
    projectId,
    designVersionId,
    calculateEstimation,
  ]);

  const handleSettingChange = (regionId, field, value) => {
    setSettings((previousSettings) => ({
      ...previousSettings,
      [regionId]: {
        ...previousSettings[regionId],
        [field]: value,
      },
    }));
  };

  const handleCalculate = () => {
    calculateEstimation();
  };

  const handleContinue = () => {
    if (
      !estimation ||
      calculating ||
      estimation.calculated_assignments === 0
    ) {
      return;
    }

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
          <p className="eyebrow">STEP 10</p>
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

        <p className="eyebrow">STEP 10</p>

        <h1>Renovation Cost Estimation</h1>

        <p>
          Configure material quantities, material rates and labour
          calculation methods. Review the detailed cost breakdown
          and total renovation estimate.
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
                <h2>Material and Cost Configuration</h2>
                <p>
                  Change any value below. The estimate automatically
                  recalculates after you pause editing.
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

                const quantityUnit = isTile
                  ? "sq ft"
                  : assignment.unit_snapshot;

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

                      <div className="estimation-field">
                        <label>
                          Material Rate (INR / {quantityUnit})
                        </label>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={regionSettings.material_rate}
                          onChange={(event) =>
                            handleSettingChange(
                              assignment.region_id,
                              "material_rate",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      <div className="estimation-field">
                        <label>Labour Calculation Method</label>

                        <select
                          value={regionSettings.labour_method}
                          onChange={(event) =>
                            handleSettingChange(
                              assignment.region_id,
                              "labour_method",
                              event.target.value
                            )
                          }
                        >
                          <option value="area">Area-based</option>
                          <option value="quantity">Quantity-based</option>
                        </select>
                      </div>

                      <div className="estimation-field">
                        <label>
                          Labour Rate (
                          {regionSettings.labour_method === "area"
                            ? "INR / sq ft"
                            : `INR / ${quantityUnit}`}
                          )
                        </label>

                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={regionSettings.labour_rate}
                          onChange={(event) =>
                            handleSettingChange(
                              assignment.region_id,
                              "labour_rate",
                              event.target.value
                            )
                          }
                        />
                      </div>
                    </div>

                    {isTile && (
                      <p className="estimation-field-note">
                        Tile quantity is calculated in pieces.
                        Material cost uses the equivalent square-foot
                        area. Quantity-based labour also uses that
                        billable area.
                      </p>
                    )}

                    {isRailing && (
                      <p className="estimation-field-note">
                        The additional allowance is added to measured
                        railing length before wastage is calculated.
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
                  : "Calculate Estimate Now"}
              </button>
            </div>

            {calculating && (
              <p className="estimation-field-note">
                Updating material quantities and renovation costs...
              </p>
            )}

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
                <h2>Category-wise Cost Summary</h2>

                {estimation.category_totals?.length > 0 ? (
                  <div className="estimation-table-wrapper">
                    <table className="estimation-cost-table">
                      <thead>
                        <tr>
                          <th>Material Category</th>
                          <th>Assignments</th>
                          <th>Material Cost</th>
                          <th>Labour Cost</th>
                          <th>Total Cost</th>
                        </tr>
                      </thead>

                      <tbody>
                        {estimation.category_totals.map((item) => (
                          <tr key={item.category}>
                            <td>{item.category}</td>
                            <td>{item.assignment_count}</td>
                            <td>{formatCurrency(item.material_cost)}</td>
                            <td>{formatCurrency(item.labour_cost)}</td>
                            <td>{formatCurrency(item.total_cost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>
                    Category totals will appear when at least one
                    assignment has been calculated successfully.
                  </p>
                )}
              </section>

              <section className="estimation-section">
                <h2>Detailed Cost Breakdown</h2>

                <div className="estimation-table-wrapper">
                  <table className="estimation-cost-table">
                    <thead>
                      <tr>
                        <th>Building Section</th>
                        <th>Selected Material</th>
                        <th>Estimated Area / Length</th>
                        <th>Required Quantity</th>
                        <th>Material Rate</th>
                        <th>Material Cost</th>
                        <th>Labour Method</th>
                        <th>Labour Rate</th>
                        <th>Labour Cost</th>
                        <th>Total</th>
                      </tr>
                    </thead>

                    <tbody>
                      {estimation.results.map((result) => (
                        <tr key={result.assignment_id}>
                          <td>
                            {result.building_section}
                            <br />
                            <small>{result.region_id}</small>
                          </td>

                          <td>{result.selected_material}</td>

                          <td>
                            {result.status === "calculated"
                              ? result.estimated_area_sq_ft !== null
                                ? `${formatNumber(result.estimated_area_sq_ft)} sq ft`
                                : `${formatNumber(result.estimated_length_ft)} ft`
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? `${formatNumber(result.final_quantity)} ${result.unit}`
                              : result.status.replaceAll("_", " ")}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? `${formatCurrency(result.material_rate)} / ${result.billable_unit}`
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? formatCurrency(result.material_cost)
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? result.labour_method
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? `${formatCurrency(result.labour_rate)} / ${result.labour_cost_basis_unit}`
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? formatCurrency(result.labour_cost)
                              : "—"}
                          </td>

                          <td>
                            {result.status === "calculated"
                              ? formatCurrency(result.total_cost)
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
                            Quantity calculation: {result.calculation_method}
                          </p>

                          <p className="estimation-method">
                            Labour calculation:{" "}
                            {result.labour_method === "area"
                              ? `${formatNumber(result.labour_cost_basis_quantity)} sq ft × ${formatCurrency(result.labour_rate)}`
                              : `${formatNumber(result.labour_cost_basis_quantity)} ${result.labour_cost_basis_unit} × ${formatCurrency(result.labour_rate)}`}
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
                <h2>Final Renovation Cost</h2>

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
          disabled={
            !estimation ||
            calculating ||
            estimation.calculated_assignments === 0
          }
        >
          Continue to Final Report →
        </button>
      </footer>
    </main>
  );
}

export default Estimation;
