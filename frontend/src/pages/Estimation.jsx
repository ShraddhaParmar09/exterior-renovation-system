import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api";
import {
  formatCurrency,
  formatNumber,
  getErrorMessage,
} from "../utils/formatters";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCalculator,
  IconCheckCircle,
  IconInfo,
  IconRefresh,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import MetricCard from "../components/MetricCard";
import StatusBadge from "../components/StatusBadge";
import "./Estimation.css";

function getDefaultLabourMethod(assignment) {
  const category = (assignment.category_snapshot || "").toLowerCase();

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
      coverage_per_unit: assignment.coverage_per_unit_snapshot ?? "",
      wastage_percentage: assignment.wastage_percentage_snapshot ?? 10,
      coats: 1,
      tile_width_ft: "",
      tile_height_ft: "",
      railing_allowance_ft: 0,
      material_rate: assignment.material_rate_snapshot ?? 0,
      labour_rate: assignment.labour_rate_snapshot ?? 0,
      labour_method: getDefaultLabourMethod(assignment),
    };
  });

  return initialSettings;
}

function restoreSavedSettings(assignments, savedEstimate) {
  const restoredSettings = getInitialSettings(assignments);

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
        coverage_per_unit: savedSetting.coverage_per_unit ?? "",
        wastage_percentage: savedSetting.wastage_percentage ?? 10,
        coats: savedSetting.coats ?? 1,
        tile_width_ft: savedSetting.tile_width_ft ?? "",
        tile_height_ft: savedSetting.tile_height_ft ?? "",
        railing_allowance_ft: savedSetting.railing_allowance_ft ?? 0,
        material_rate: savedSetting.material_rate ?? 0,
        labour_rate: savedSetting.labour_rate ?? 0,
        labour_method: savedSetting.labour_method || "area",
      };
    });

    return restoredSettings;
  }

  // Fallback recovery for older saved estimates without stored settings array.
  (savedEstimate.result?.results || []).forEach((result) => {
    const regionId = result.region_id;
    if (!restoredSettings[regionId]) return;

    restoredSettings[regionId] = {
      ...restoredSettings[regionId],
      coverage_per_unit:
        result.coverage_per_unit ??
        restoredSettings[regionId].coverage_per_unit,
      wastage_percentage:
        result.wastage_percentage ??
        restoredSettings[regionId].wastage_percentage,
      coats: result.coats ?? restoredSettings[regionId].coats,
      material_rate:
        result.material_rate ?? restoredSettings[regionId].material_rate,
      labour_rate:
        result.labour_rate ?? restoredSettings[regionId].labour_rate,
      labour_method:
        result.labour_method || restoredSettings[regionId].labour_method,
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
    const regionSettings = settings[assignment.region_id] || {};

    return {
      region_id: assignment.region_id,
      coverage_per_unit: toNumberOrNull(regionSettings.coverage_per_unit),
      wastage_percentage: toNumberOrNull(regionSettings.wastage_percentage),
      coats: toNumberOrNull(regionSettings.coats) ?? 1,
      tile_width_ft: toNumberOrNull(regionSettings.tile_width_ft),
      tile_height_ft: toNumberOrNull(regionSettings.tile_height_ft),
      railing_allowance_ft:
        toNumberOrNull(regionSettings.railing_allowance_ft) ?? 0,
      material_rate: toNumberOrNull(regionSettings.material_rate),
      labour_rate: toNumberOrNull(regionSettings.labour_rate),
      labour_method: regionSettings.labour_method || "area",
    };
  });
}

function Estimation({
  onBack,
  onContinue,
  uploadedProject,
  designVersionId,
  onNotify,
}) {
  const projectId = uploadedProject?.project_id;

  const [assignments, setAssignments] = useState([]);
  const [settings, setSettings] = useState({});
  const [estimation, setEstimation] = useState(null);

  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [settingsReady, setSettingsReady] = useState(false);
  const [saveState, setSaveState] = useState("idle"); // idle | pending | saving | saved | error
  const [error, setError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  // Prevent automatic recalculation from overwriting a restored estimate on load.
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
      setSaveState("idle");
      setError("");
      skipNextAutoCalculation.current = false;

      try {
        const assignmentResponse = await api.get(
          `/api/projects/${projectId}/design-versions/${designVersionId}/assignments`
        );

        if (!isActive) return;

        const loadedAssignments = assignmentResponse.data.assignments || [];
        setAssignments(loadedAssignments);

        const defaultSettings = getInitialSettings(loadedAssignments);

        if (loadedAssignments.length === 0) {
          setSettings(defaultSettings);
          setSettingsReady(true);
          return;
        }

        try {
          const savedResponse = await api.get(
            `/api/projects/${projectId}/design-versions/${designVersionId}/estimation`
          );

          if (!isActive) return;

          const savedEstimate = savedResponse.data;
          setEstimation(savedEstimate.result || null);
          setSettings(restoreSavedSettings(loadedAssignments, savedEstimate));
          setSaveState("saved");
          skipNextAutoCalculation.current = true;
        } catch (savedError) {
          if (!isActive) return;

          if (savedError.response?.status === 404) {
            setSettings(defaultSettings);
            setSaveState("pending");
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
            getErrorMessage(loadError, "Unable to load renovation estimation.")
          );
          setSaveState("error");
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
  }, [projectId, designVersionId, reloadCount]);

  const calculateEstimation = useCallback(async (manual = false) => {
    if (!projectId || !designVersionId || assignments.length === 0) {
      return;
    }

    setCalculating(true);
    setSaveState("saving");
    setError("");

    try {
      const payloadSettings = buildPayloadSettings(assignments, settings);

      const response = await api.post(
        `/api/projects/${projectId}/design-versions/${designVersionId}/estimation`,
        { settings: payloadSettings }
      );

      setEstimation(response.data);
      setSaveState("saved");

      if (manual) {
        onNotify?.("Cost estimate recalculated and saved.", "success");
      }
    } catch (calculationError) {
      const msg = getErrorMessage(
        calculationError,
        "Unable to calculate material quantities and costs."
      );
      setError(msg);
      setSaveState("error");
      if (manual) {
        onNotify?.(msg, "danger");
      }
    } finally {
      setCalculating(false);
    }
  }, [projectId, designVersionId, assignments, settings, onNotify]);

  // Debounced auto-save recalculation after edits pause.
  useEffect(() => {
    if (!settingsReady || loading || assignments.length === 0) {
      return undefined;
    }

    if (skipNextAutoCalculation.current) {
      skipNextAutoCalculation.current = false;
      return undefined;
    }

    const timeoutId = setTimeout(() => {
      calculateEstimation(false);
    }, 700);

    return () => clearTimeout(timeoutId);
  }, [
    settings,
    settingsReady,
    loading,
    assignments,
    calculateEstimation,
  ]);

  const handleSettingChange = (regionId, field, value) => {
    setSaveState("pending");
    setSettings((previousSettings) => ({
      ...previousSettings,
      [regionId]: {
        ...previousSettings[regionId],
        [field]: value,
      },
    }));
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

  const renderSaveBadge = () => {
    if (calculating || saveState === "saving") {
      return <StatusBadge label="Calculating & saving..." tone="info" dot />;
    }
    if (saveState === "pending") {
      return <StatusBadge label="Recalculating soon..." tone="warning" dot />;
    }
    if (saveState === "error") {
      return <StatusBadge label="Save failed" tone="danger" dot />;
    }
    if (saveState === "saved") {
      return <StatusBadge label="Estimate saved" tone="success" dot />;
    }
    return null;
  };

  if (loading) {
    return (
      <main className="page-shell estimation-page">
        <div className="surface-card estimation-loading">
          <div className="spinner spinner--lg" aria-hidden="true" />
          <p>Loading material assignments, measurements, and saved estimates...</p>
        </div>
      </main>
    );
  }

  if (error && !estimation) {
    return (
      <main className="page-shell estimation-page">
        <header className="screen-header estimation-header">
          <div>
            <span className="eyebrow">Step 5 of 6</span>
            <h1>Renovation Cost Estimation</h1>
          </div>
        </header>

        <EmptyState
          tone="danger"
          icon={<IconAlertTriangle size={22} />}
          title="Unable to load estimation"
          description={error}
          action={
            <div className="estimation-error-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onBack}
              >
                <IconArrowLeft size={15} />
                <span>Back to Preview</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setReloadCount((c) => c + 1)}
              >
                <IconRefresh size={15} />
                <span>Try Again</span>
              </button>
            </div>
          }
        />
      </main>
    );
  }

  return (
    <main className="page-shell estimation-page">
      <header className="screen-header estimation-header">
        <div>
          <span className="eyebrow">Step 5 of 6</span>
          <h1>Renovation Cost Estimation</h1>
          <p>
            Configure coverage, wastage, coats, material rates, and labour
            methods per region. Changes automatically recalculate and save after
            you pause editing.
          </p>
        </div>

        <div className="estimation-header__badges">
          {estimation?.design_version_name && (
            <StatusBadge
              label={estimation.design_version_name}
              tone="accent"
            />
          )}
          {renderSaveBadge()}
        </div>
      </header>

      {assignments.length === 0 ? (
        <EmptyState
          icon={<IconCalculator size={22} />}
          title="No material assignments found"
          description="Assign at least one material to this design version before generating a cost estimate."
          action={
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onBack}
            >
              <IconArrowLeft size={15} />
              <span>Return to Preview</span>
            </button>
          }
        />
      ) : (
        <>
          {/* Summary Strip */}
          {estimation && (
            <section
              className="estimation-kpi-grid"
              aria-label="Estimation overview"
            >
              <MetricCard
                label="Gross Wall Area"
                value={formatNumber(
                  estimation.area_summary?.gross_wall_area_sq_ft
                )}
                unit="sq ft"
              />
              <MetricCard
                label="Openings Deduction"
                value={formatNumber(
                  estimation.area_summary?.opening_area_sq_ft
                )}
                unit="sq ft"
              />
              <MetricCard
                label="Net Paintable Area"
                value={formatNumber(
                  estimation.area_summary?.net_paintable_area_sq_ft
                )}
                unit="sq ft"
              />
              <MetricCard
                label="Estimated Grand Total"
                value={formatCurrency(estimation.grand_total)}
                hint={`${estimation.calculated_assignments} / ${estimation.total_assignments} regions calculated`}
                tone="accent"
              />
            </section>
          )}

          {/* Region Configuration Cards */}
          <section
            className="estimation-section"
            aria-labelledby="est-config-heading"
          >
            <div className="estimation-section__head">
              <div>
                <h2 id="est-config-heading">Material &amp; Rate Configuration</h2>
                <p>
                  Edit parameters for any assigned region. Calculations sync
                  automatically with the saved estimate used by the PDF report.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={() => calculateEstimation(true)}
                disabled={calculating}
              >
                <IconRefresh size={14} />
                <span>
                  {calculating ? "Calculating..." : "Recalculate Now"}
                </span>
              </button>
            </div>

            {error && (
              <div className="callout callout--danger" role="alert">
                <IconAlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="estimation-config-list">
              {assignments.map((assignment) => {
                const regionSettings = settings[assignment.region_id] || {};
                const category = (
                  assignment.category_snapshot || ""
                ).toLowerCase();

                const isPaint = category.includes("paint");
                const isTile = category.includes("tile");
                const isRailing = assignment.unit_snapshot === "running ft";
                const result = getResult(assignment.region_id);
                const quantityUnit = isTile
                  ? "sq ft"
                  : assignment.unit_snapshot;

                const fieldPrefix = `est-${assignment.region_id}`;

                return (
                  <article
                    className="surface-card estimation-config-card"
                    key={assignment.assignment_id}
                  >
                    <div className="estimation-config-card__head">
                      <div>
                        <div className="estimation-config-card__meta">
                          <span className="estimation-region-chip">
                            {assignment.region_id}
                          </span>
                          <span className="estimation-category-text">
                            {assignment.category_snapshot}
                          </span>
                        </div>
                        <h3>{assignment.material_name_snapshot}</h3>
                      </div>

                      <div className="estimation-config-card__status">
                        {result?.status === "calculated" && (
                          <strong className="estimation-inline-total tabular-nums">
                            {formatCurrency(result.total_cost)}
                          </strong>
                        )}
                        {result && (
                          <StatusBadge
                            label={result.status.replaceAll("_", " ")}
                            tone={
                              result.status === "calculated"
                                ? "success"
                                : "warning"
                            }
                            dot
                          />
                        )}
                      </div>
                    </div>

                    <div className="estimation-config-card__body">
                      <div className="estimation-input-grid">
                        {!isRailing && (
                          <div className="form-field">
                            <label htmlFor={`${fieldPrefix}-coverage`}>
                              Coverage (sq ft / unit)
                            </label>
                            <input
                              id={`${fieldPrefix}-coverage`}
                              type="number"
                              min="0.01"
                              step="0.01"
                              className="input-control tabular-nums"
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

                        <div className="form-field">
                          <label htmlFor={`${fieldPrefix}-wastage`}>
                            Wastage (%)
                          </label>
                          <input
                            id={`${fieldPrefix}-wastage`}
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            className="input-control tabular-nums"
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
                          <div className="form-field">
                            <label htmlFor={`${fieldPrefix}-coats`}>
                              Number of Coats
                            </label>
                            <input
                              id={`${fieldPrefix}-coats`}
                              type="number"
                              min="1"
                              step="1"
                              className="input-control tabular-nums"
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
                            <div className="form-field">
                              <label htmlFor={`${fieldPrefix}-tile-w`}>
                                Tile Width (ft)
                              </label>
                              <input
                                id={`${fieldPrefix}-tile-w`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                className="input-control tabular-nums"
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

                            <div className="form-field">
                              <label htmlFor={`${fieldPrefix}-tile-h`}>
                                Tile Height (ft)
                              </label>
                              <input
                                id={`${fieldPrefix}-tile-h`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                className="input-control tabular-nums"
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
                          <div className="form-field">
                            <label htmlFor={`${fieldPrefix}-allowance`}>
                              Additional Allowance (ft)
                            </label>
                            <input
                              id={`${fieldPrefix}-allowance`}
                              type="number"
                              min="0"
                              step="0.1"
                              className="input-control tabular-nums"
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

                        <div className="form-field">
                          <label htmlFor={`${fieldPrefix}-mat-rate`}>
                            Material Rate (INR / {quantityUnit})
                          </label>
                          <input
                            id={`${fieldPrefix}-mat-rate`}
                            type="number"
                            min="0"
                            step="0.01"
                            className="input-control tabular-nums"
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

                        <div className="form-field">
                          <label htmlFor={`${fieldPrefix}-labour-method`}>
                            Labour Calculation Method
                          </label>
                          <select
                            id={`${fieldPrefix}-labour-method`}
                            className="select-control"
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

                        <div className="form-field">
                          <label htmlFor={`${fieldPrefix}-labour-rate`}>
                            Labour Rate (
                            {regionSettings.labour_method === "area"
                              ? "INR / sq ft"
                              : `INR / ${quantityUnit}`}
                            )
                          </label>
                          <input
                            id={`${fieldPrefix}-labour-rate`}
                            type="number"
                            min="0"
                            step="0.01"
                            className="input-control tabular-nums"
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
                          Tile quantity is calculated in pieces; material cost
                          and quantity-based labour use the equivalent
                          square-foot billable area.
                        </p>
                      )}

                      {isRailing && (
                        <p className="estimation-field-note">
                          Additional allowance is added to the measured railing
                          length before wastage is applied.
                        </p>
                      )}

                      {result?.message && (
                        <div className="callout callout--warning" role="alert">
                          <IconAlertTriangle size={15} />
                          <span>{result.message}</span>
                        </div>
                      )}

                      {result?.status === "calculated" && (
                        <div className="estimation-region-subtotal">
                          <span>
                            Final Qty:{" "}
                            <strong className="tabular-nums">
                              {formatNumber(result.final_quantity)}{" "}
                              {result.unit}
                            </strong>
                          </span>
                          <span>
                            Material:{" "}
                            <strong className="tabular-nums">
                              {formatCurrency(result.material_cost)}
                            </strong>
                          </span>
                          <span>
                            Labour:{" "}
                            <strong className="tabular-nums">
                              {formatCurrency(result.labour_cost)}
                            </strong>
                          </span>
                          <span className="estimation-region-subtotal__total">
                            Region Total:{" "}
                            <strong className="tabular-nums">
                              {formatCurrency(result.total_cost)}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {estimation && (
            <>
              {/* Category-wise Summary Table */}
              <section
                className="estimation-section"
                aria-labelledby="est-category-heading"
              >
                <div className="estimation-section__head">
                  <div>
                    <h2 id="est-category-heading">Category-wise Cost Summary</h2>
                    <p>Aggregated material and labour expenditure by material category.</p>
                  </div>
                </div>

                {estimation.category_totals?.length > 0 ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Material Category</th>
                          <th className="num">Assignments</th>
                          <th className="num">Material Cost</th>
                          <th className="num">Labour Cost</th>
                          <th className="num">Total Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {estimation.category_totals.map((item) => (
                          <tr key={item.category}>
                            <td>
                              <strong>{item.category}</strong>
                            </td>
                            <td className="num">{item.assignment_count}</td>
                            <td className="num">
                              {formatCurrency(item.material_cost)}
                            </td>
                            <td className="num">
                              {formatCurrency(item.labour_cost)}
                            </td>
                            <td className="num">
                              <strong>{formatCurrency(item.total_cost)}</strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="table-total-row">
                          <td>Grand Total</td>
                          <td className="num">
                            {estimation.calculated_assignments}
                          </td>
                          <td className="num">
                            {formatCurrency(estimation.total_material_cost)}
                          </td>
                          <td className="num">
                            {formatCurrency(estimation.total_labour_cost)}
                          </td>
                          <td className="num">
                            {formatCurrency(estimation.grand_total)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                ) : (
                  <p className="estimation-muted-text">
                    Category totals will appear once at least one assignment is
                    calculated.
                  </p>
                )}
              </section>

              {/* Detailed Line-Item Table */}
              <section
                className="estimation-section"
                aria-labelledby="est-detail-heading"
              >
                <div className="estimation-section__head">
                  <div>
                    <h2 id="est-detail-heading">Detailed Cost Breakdown</h2>
                    <p>Region-wise quantities, unit rates, labour method, and totals.</p>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Building Section</th>
                        <th>Material</th>
                        <th className="num">Area / Length</th>
                        <th className="num">Required Qty</th>
                        <th className="num">Mat. Rate</th>
                        <th className="num">Mat. Cost</th>
                        <th>Labour</th>
                        <th className="num">Labour Rate</th>
                        <th className="num">Labour Cost</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estimation.results.map((result) => (
                        <tr key={result.assignment_id}>
                          <td>
                            <strong>{result.building_section}</strong>
                            <div className="table-subtext">
                              {result.region_id}
                            </div>
                          </td>
                          <td>{result.selected_material}</td>
                          <td className="num">
                            {result.status === "calculated"
                              ? result.estimated_area_sq_ft !== null
                                ? `${formatNumber(result.estimated_area_sq_ft)} sq ft`
                                : `${formatNumber(result.estimated_length_ft)} ft`
                              : "—"}
                          </td>
                          <td className="num">
                            {result.status === "calculated"
                              ? `${formatNumber(result.final_quantity)} ${result.unit}`
                              : result.status.replaceAll("_", " ")}
                          </td>
                          <td className="num">
                            {result.status === "calculated"
                              ? `${formatCurrency(result.material_rate)} / ${result.billable_unit}`
                              : "—"}
                          </td>
                          <td className="num">
                            {result.status === "calculated"
                              ? formatCurrency(result.material_cost)
                              : "—"}
                          </td>
                          <td className="capitalize">
                            {result.status === "calculated"
                              ? result.labour_method
                              : "—"}
                          </td>
                          <td className="num">
                            {result.status === "calculated"
                              ? `${formatCurrency(result.labour_rate)} / ${result.labour_cost_basis_unit}`
                              : "—"}
                          </td>
                          <td className="num">
                            {result.status === "calculated"
                              ? formatCurrency(result.labour_cost)
                              : "—"}
                          </td>
                          <td className="num">
                            <strong>
                              {result.status === "calculated"
                                ? formatCurrency(result.total_cost)
                                : "—"}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Transparent Quantity Formula Cards */}
              <section
                className="estimation-section"
                aria-labelledby="est-qty-heading"
              >
                <div className="estimation-section__head">
                  <div>
                    <h2 id="est-qty-heading">Quantity Calculation Transparency</h2>
                    <p>
                      Base quantities, wastage allowances, and exact formulas
                      used for each building region.
                    </p>
                  </div>
                </div>

                <div className="estimation-results-grid">
                  {estimation.results.map((result) => (
                    <article
                      className="surface-card estimation-result-card"
                      key={result.assignment_id}
                    >
                      <div className="estimation-config-card__head">
                        <div>
                          <div className="estimation-config-card__meta">
                            <span className="estimation-region-chip">
                              {result.region_id}
                            </span>
                            <span className="estimation-category-text">
                              {result.category}
                            </span>
                          </div>
                          <h3>{result.material_name}</h3>
                        </div>
                        <StatusBadge
                          label={result.status.replaceAll("_", " ")}
                          tone={
                            result.status === "calculated"
                              ? "success"
                              : "warning"
                          }
                          dot
                        />
                      </div>

                      {result.status === "calculated" ? (
                        <div className="estimation-result-body">
                          <dl className="estimation-qty-grid">
                            <div>
                              <dt>Base Quantity</dt>
                              <dd className="tabular-nums">
                                {formatNumber(result.base_quantity)}{" "}
                                {result.unit}
                              </dd>
                            </div>
                            <div>
                              <dt>Wastage Quantity</dt>
                              <dd className="tabular-nums">
                                {formatNumber(result.wastage_quantity)}{" "}
                                {result.unit}
                              </dd>
                            </div>
                            {Number(result.allowance_quantity) > 0 && (
                              <div>
                                <dt>Allowance</dt>
                                <dd className="tabular-nums">
                                  {formatNumber(result.allowance_quantity)}{" "}
                                  {result.unit}
                                </dd>
                              </div>
                            )}
                            <div className="is-highlight">
                              <dt>Final Required Quantity</dt>
                              <dd className="tabular-nums">
                                {formatNumber(result.final_quantity)}{" "}
                                {result.unit}
                              </dd>
                            </div>
                          </dl>

                          <div className="estimation-formulas">
                            <p>
                              <strong>Quantity:</strong>{" "}
                              {result.calculation_method}
                            </p>
                            <p>
                              <strong>Labour:</strong>{" "}
                              {result.labour_method === "area"
                                ? `${formatNumber(result.labour_cost_basis_quantity)} sq ft × ${formatCurrency(result.labour_rate)}`
                                : `${formatNumber(result.labour_cost_basis_quantity)} ${result.labour_cost_basis_unit} × ${formatCurrency(result.labour_rate)}`}
                            </p>
                          </div>

                          <dl className="estimation-cost-row">
                            <div>
                              <dt>Material Cost</dt>
                              <dd className="tabular-nums">
                                {formatCurrency(result.material_cost)}
                              </dd>
                            </div>
                            <div>
                              <dt>Labour Cost</dt>
                              <dd className="tabular-nums">
                                {formatCurrency(result.labour_cost)}
                              </dd>
                            </div>
                            <div>
                              <dt>Total Cost</dt>
                              <dd className="tabular-nums">
                                <strong>
                                  {formatCurrency(result.total_cost)}
                                </strong>
                              </dd>
                            </div>
                          </dl>
                        </div>
                      ) : (
                        <div className="estimation-result-body">
                          <div className="callout callout--warning">
                            <IconAlertTriangle size={15} />
                            <span>
                              {result.message ||
                                "This assignment could not be calculated."}
                            </span>
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </section>

              {/* Final Cost Breakdown */}
              <section
                className="surface-card surface-card--padded estimation-grand-card"
                aria-labelledby="est-final-heading"
              >
                <div className="estimation-grand-card__head">
                  <div>
                    <span className="eyebrow">Budget Summary</span>
                    <h2 id="est-final-heading">Final Renovation Estimate</h2>
                  </div>
                  <StatusBadge
                    label="Currency: INR"
                    tone="neutral"
                  />
                </div>

                <div className="estimation-grand-grid">
                  <MetricCard
                    label="Total Material Cost"
                    value={formatCurrency(estimation.total_material_cost)}
                  />
                  <MetricCard
                    label="Total Labour Cost"
                    value={formatCurrency(estimation.total_labour_cost)}
                  />
                  <MetricCard
                    label="Additional Charges / Tax"
                    value="Not included"
                    hint="Material & labour estimate only"
                  />
                  <MetricCard
                    label="Grand Total"
                    value={formatCurrency(estimation.grand_total)}
                    hint="Matches downloadable PDF report"
                    tone="accent"
                  />
                </div>

                <div className="callout callout--info">
                  <IconInfo size={16} />
                  <span>{estimation.notice}</span>
                </div>
              </section>
            </>
          )}
        </>
      )}

      <footer className="estimation-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>Back to Preview</span>
        </button>

        <div className="estimation-footer__right">
          {saveState === "saved" && (
            <span className="estimation-saved-hint">
              <IconCheckCircle size={14} />
              <span>Saved to project</span>
            </span>
          )}
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleContinue}
            disabled={
              !estimation ||
              calculating ||
              estimation.calculated_assignments === 0
            }
          >
            <span>Continue to Final Report</span>
            <IconArrowRight size={16} />
          </button>
        </div>
      </footer>
    </main>
  );
}

export default Estimation;
