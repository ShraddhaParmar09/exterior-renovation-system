
import { useEffect, useState } from "react";
import api from "../services/api";
import {
  Stage,
  Layer,
  Image as KonvaImage,
  Line,
  Circle,
  Text,
} from "react-konva";

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 600;

const REGION_TYPES = [
  "Main Wall",
  "Window",
  "Door",
  "Balcony",
  "Pillar",
  "Parapet Wall",
  "Gate Area",
  "Roof Edge",
];

const MEASUREMENT_METHOD_OPTIONS = [
  "Manual measurement",
  "Reference-based estimate",
  "Assumption",
];

function getPolygonBounds(points) {
  const xs = points.filter((_, index) => index % 2 === 0);
  const ys = points.filter((_, index) => index % 2 !== 0);

  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

function getMeasurementFromState(state, regionId) {
  return (
    state[regionId] || {
      width: "",
      height: "",
      depth: "",
      railingLength: "",
      measurementMethod: "Manual measurement",
      confidence: "User measured",
      assumption: "",
      isCladding: false,
      isConfirmed: false,
    }
  );
}

function getInitialMeasurement(region) {
  const saved = region.measurement || {};

  return {
    width: saved.width ?? "",
    height: saved.height ?? "",
    depth: saved.depth ?? "",
    railingLength: saved.railing_length_ft ?? saved.railing_length ?? "",
    measurementMethod:
      saved.measurement_method || "Manual measurement",
    confidence: saved.confidence || "User measured",
    assumption: saved.assumption || "",
    isCladding: saved.is_cladding ?? false,
    isConfirmed: saved.is_confirmed ?? false,
  };
}

function calculateRegionArea(region, measurement) {
  const width = Number(measurement.width);
  const height = Number(measurement.height);
  const depth = Number(measurement.depth);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return 0;
  }

  if (region.type === "Pillar") {
    if (!Number.isFinite(depth) || depth <= 0) {
      return 0;
    }

    return 2 * (width + depth) * height;
  }

  return width * height;
}

function RegionIdentification({
  onBack,
  onContinue,
  uploadedProject,
}) {
  const [houseImage, setHouseImage] = useState(null);
  const [imageBounds, setImageBounds] = useState(null);
  const [currentPoints, setCurrentPoints] = useState([]);
  const [completedPolygons, setCompletedPolygons] = useState([]);
  const [selectedRegionId, setSelectedRegionId] = useState(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [referenceRegionId, setReferenceRegionId] = useState("");
  const [referenceWidth, setReferenceWidth] = useState("");
  const [measurements, setMeasurements] = useState({});

  const [measurementError, setMeasurementError] = useState("");
  const [measurementSuccess, setMeasurementSuccess] = useState("");

  useEffect(() => {
    const imageUrl = uploadedProject?.image?.image_url;

    if (!imageUrl) {
      return;
    }

    const image = new window.Image();

    image.onload = () => {
      const imageScale = Math.min(
        CANVAS_WIDTH / image.width,
        CANVAS_HEIGHT / image.height
      );

      const width = image.width * imageScale;
      const height = image.height * imageScale;

      setHouseImage(image);
      setImageBounds({
        x: (CANVAS_WIDTH - width) / 2,
        y: (CANVAS_HEIGHT - height) / 2,
        width,
        height,
      });

      setImageLoading(false);
      setImageError("");
    };

    image.onerror = () => {
      setImageLoading(false);
      setImageError("Unable to load the uploaded house photograph.");
    };

    image.src = imageUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [uploadedProject]);

  // Restore saved regions and measurements, but never restore
  // an old reference region or known reference width.
  useEffect(() => {
    if (!uploadedProject?.project_id || !imageBounds) {
      return;
    }

    let isActive = true;

    const loadSavedRegions = async () => {
      try {
        setSaveError("");

        const response = await api.get(
          `/api/projects/${uploadedProject.project_id}/regions`
        );

        if (!isActive) return;

        const savedRegions = response.data.regions || [];

        const imageWidth = uploadedProject.image.width;
        const imageHeight = uploadedProject.image.height;

        const restoredRegions = savedRegions.map((region) => {
          const canvasCoordinates = [];

          for (
            let i = 0;
            i < region.polygon_coordinates.length;
            i += 2
          ) {
            const originalX = region.polygon_coordinates[i];
            const originalY = region.polygon_coordinates[i + 1];

            const canvasX =
              imageBounds.x +
              (originalX / imageWidth) * imageBounds.width;

            const canvasY =
              imageBounds.y +
              (originalY / imageHeight) * imageBounds.height;

            canvasCoordinates.push(canvasX, canvasY);
          }

          return {
            id: region.region_id,
            type: region.region_type,
            points: canvasCoordinates,
            measurement: region.estimated_dimensions || null,
          };
        });

        setCompletedPolygons(restoredRegions);
        setCurrentPoints([]);
        setSelectedRegionId(null);

        setMeasurements(
          Object.fromEntries(
            restoredRegions.map((region) => [
              region.id,
              getInitialMeasurement(region),
            ])
          )
        );

        // Start with a blank reference selection every time.
        setReferenceRegionId("");
        setReferenceWidth("");

        setIsConfirmed(
          restoredRegions.length > 0 &&
            savedRegions.every((region) => region.is_confirmed)
        );
      } catch (error) {
        console.error("Error loading saved regions:", error);

        if (isActive) {
          setSaveError("Unable to load previously saved regions.");
        }
      }
    };

    loadSavedRegions();

    return () => {
      isActive = false;
    };
  }, [uploadedProject, imageBounds]);

  const getMeasurement = (regionId) =>
    getMeasurementFromState(measurements, regionId);

  const updateMeasurement = (regionId, field, value) => {
    setMeasurements((previous) => ({
      ...previous,
      [regionId]: {
        ...getMeasurementFromState(previous, regionId),
        [field]: value,
        isConfirmed: false,
      },
    }));

    setMeasurementSuccess("");
  };

  // Calculate scale only from a reference explicitly entered
  // during the current editing session.
  const getScale = () => {
    if (
      !referenceRegionId ||
      referenceWidth.trim() === "" ||
      !imageBounds
    ) {
      return null;
    }

    const referenceRegion = completedPolygons.find(
      (region) => region.id === referenceRegionId
    );

    if (!referenceRegion) return null;

    const referenceBounds = getPolygonBounds(referenceRegion.points);
    const knownWidth = Number(referenceWidth);

    if (
      !Number.isFinite(knownWidth) ||
      knownWidth <= 0 ||
      referenceBounds.width <= 0
    ) {
      return null;
    }

    return knownWidth / referenceBounds.width;
  };

  const scale = getScale();

  const handleApplyReferenceScale = () => {
    if (!scale) {
      setMeasurementError(
        "Select a reference region and enter its actual real-world width before applying the reference scale."
      );
      return;
    }

    const updated = {};

    completedPolygons.forEach((region) => {
      const bounds = getPolygonBounds(region.points);
      const current = getMeasurement(region.id);

      updated[region.id] = {
        ...current,
        width:
          current.width === ""
            ? (bounds.width * scale).toFixed(2)
            : current.width,
        height:
          current.height === ""
            ? (bounds.height * scale).toFixed(2)
            : current.height,
        measurementMethod: "Reference-based estimate",
        confidence: "Reference-based estimate",
        assumption:
          current.assumption ||
          "Estimated from the selected reference width. Perspective and surface orientation may affect accuracy.",
        isConfirmed: false,
      };
    });

    setMeasurements((previous) => ({
      ...previous,
      ...updated,
    }));

    setMeasurementError("");
    setMeasurementSuccess(
      "Reference-based estimates filled in. Review and correct each region."
    );
  };

  const handleCanvasClick = (event) => {
    if (isConfirmed) return;
    if (!imageBounds) return;

    const stage = event.target.getStage();
    const pointer = stage.getPointerPosition();

    if (!pointer) return;

    const insideImage =
      pointer.x >= imageBounds.x &&
      pointer.x <= imageBounds.x + imageBounds.width &&
      pointer.y >= imageBounds.y &&
      pointer.y <= imageBounds.y + imageBounds.height;

    if (!insideImage) return;

    setCurrentPoints((previousPoints) => [
      ...previousPoints,
      pointer.x,
      pointer.y,
    ]);
  };

  const finishPolygon = () => {
    if (isConfirmed || currentPoints.length < 6) return;

    setCompletedPolygons((previousPolygons) => [
      ...previousPolygons,
      {
        id: `R${
          previousPolygons.reduce((maxId, region) => {
            const number = Number(region.id.slice(1));
            return Math.max(maxId, number);
          }, 0) + 1
        }`,
        type: "",
        points: currentPoints,
      },
    ]);

    setCurrentPoints([]);
  };

  const undoLastPoint = () => {
    if (isConfirmed) return;

    setCurrentPoints((previousPoints) =>
      previousPoints.slice(0, -2)
    );
  };

  const clearCurrentPolygon = () => {
    if (isConfirmed) return;
    setCurrentPoints([]);
  };

  const deleteSelectedRegion = () => {
    if (isConfirmed || !selectedRegionId) return;

    setCompletedPolygons((previousRegions) =>
      previousRegions.filter(
        (region) => region.id !== selectedRegionId
      )
    );

    setMeasurements((previous) => {
      const updated = { ...previous };
      delete updated[selectedRegionId];
      return updated;
    });

    if (referenceRegionId === selectedRegionId) {
      setReferenceRegionId("");
      setReferenceWidth("");
    }

    setSelectedRegionId(null);
  };

  const confirmRegions = () => {
    if (completedPolygons.length === 0) {
      setImageError("Please draw at least one region before confirming.");
      return;
    }

    const unlabelledRegion = completedPolygons.find(
      (region) => !region.type
    );

    if (unlabelledRegion) {
      setSelectedRegionId(unlabelledRegion.id);
      setImageError(
        `Please assign a type to ${unlabelledRegion.id} before confirming.`
      );
      return;
    }

    setImageError("");
    setIsConfirmed(true);
  };

  const editRegions = () => {
    setIsConfirmed(false);
    setMeasurementError("");
    setMeasurementSuccess("");
  };

  const validateMeasurements = () => {
    for (const region of completedPolygons) {
      const measurement = getMeasurement(region.id);
      const width = Number(measurement.width);
      const height = Number(measurement.height);

      if (
        measurement.width === "" ||
        measurement.height === "" ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
      ) {
        setSelectedRegionId(region.id);
        setMeasurementError(
          `${region.id} needs a valid width and height greater than zero.`
        );
        return false;
      }

      if (region.type === "Pillar") {
        const depth = Number(measurement.depth);

        if (
          measurement.depth === "" ||
          !Number.isFinite(depth) ||
          depth <= 0
        ) {
          setSelectedRegionId(region.id);
          setMeasurementError(
            `${region.id} needs a valid pillar depth greater than zero.`
          );
          return false;
        }
      }

      if (!measurement.isConfirmed) {
        setSelectedRegionId(region.id);
        setMeasurementError(
          `Please confirm the measurement for ${region.id}.`
        );
        return false;
      }
    }

    return true;
  };

  const confirmMeasurement = (regionId) => {
    const measurement = getMeasurement(regionId);
    const width = Number(measurement.width);
    const height = Number(measurement.height);

    if (
      measurement.width === "" ||
      measurement.height === "" ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      setMeasurementError(
        "Enter a valid width and height greater than zero."
      );
      return;
    }

    const region = completedPolygons.find(
      (item) => item.id === regionId
    );

    if (region?.type === "Pillar") {
      const depth = Number(measurement.depth);

      if (
        measurement.depth === "" ||
        !Number.isFinite(depth) ||
        depth <= 0
      ) {
        setMeasurementError(
          "Enter a valid pillar depth greater than zero."
        );
        return;
      }
    }

    if (
      measurement.measurementMethod === "Assumption" &&
      !measurement.assumption.trim()
    ) {
      setMeasurementError(
        "Please describe the assumption used for this measurement."
      );
      return;
    }

    let confidence = "User measured";

    if (
      measurement.measurementMethod === "Reference-based estimate"
    ) {
      confidence = "Reference-based estimate";
    } else if (measurement.measurementMethod === "Assumption") {
      confidence = "Assumption-based estimate";
    }

    setMeasurements((previous) => ({
      ...previous,
      [regionId]: {
        ...getMeasurementFromState(previous, regionId),
        confidence,
        isConfirmed: true,
      },
    }));

    setMeasurementError("");
    setMeasurementSuccess(`${regionId} measurement confirmed.`);
  };

  const calculateSummary = () => {
    let grossWallArea = 0;
    let openingArea = 0;
    let balconyArea = 0;
    let pillarArea = 0;
    let railingLength = 0;
    let claddingArea = 0;

    completedPolygons.forEach((region) => {
      const measurement = getMeasurement(region.id);
      const area = calculateRegionArea(region, measurement);

      if (
        region.type === "Main Wall" ||
        region.type === "Parapet Wall" ||
        region.type === "Roof Edge"
      ) {
        grossWallArea += area;
      }

      if (region.type === "Window" || region.type === "Door") {
        openingArea += area;
      }

      if (region.type === "Balcony") {
        balconyArea += area;
      }

      if (region.type === "Pillar") {
        pillarArea += area;
      }

      if (measurement.railingLength !== "") {
        const length = Number(measurement.railingLength);

        if (Number.isFinite(length) && length > 0) {
          railingLength += length;
        }
      }

      if (
        measurement.isCladding &&
        (region.type === "Balcony" || region.type === "Pillar")
      ) {
        claddingArea += area;
      }
    });

    const netWallArea = Math.max(0, grossWallArea - openingArea);

    return {
      grossWallArea,
      openingArea,
      netWallArea,
      balconyArea,
      pillarArea,
      railingLength,
      claddingArea,
    };
  };

  const handleContinue = async () => {
    if (!isConfirmed || isSaving) return;

    if (
      !uploadedProject?.project_id ||
      !uploadedProject?.image?.width ||
      !uploadedProject?.image?.height ||
      !imageBounds
    ) {
      setSaveError("Project or image information is missing.");
      return;
    }

    setMeasurementError("");

    if (!validateMeasurements()) {
      return;
    }

    setIsSaving(true);
    setSaveError("");

    try {
      const imageWidth = uploadedProject.image.width;
      const imageHeight = uploadedProject.image.height;

      const reference = scale
        ? {
            region_id: referenceRegionId,
            known_width: Number(referenceWidth),
            scale_ft_per_pixel: scale,
            unit: "ft",
          }
        : null;

      const regions = completedPolygons.map((region) => {
        const originalCoordinates = [];

        for (let i = 0; i < region.points.length; i += 2) {
          const originalX =
            ((region.points[i] - imageBounds.x) /
              imageBounds.width) *
            imageWidth;

          const originalY =
            ((region.points[i + 1] - imageBounds.y) /
              imageBounds.height) *
            imageHeight;

          originalCoordinates.push(originalX, originalY);
        }

        const measurement = getMeasurement(region.id);
        const width = Number(measurement.width);
        const height = Number(measurement.height);
        const depth =
          measurement.depth === ""
            ? null
            : Number(measurement.depth);

        const area = calculateRegionArea(region, measurement);

        return {
          region_id: region.id,
          region_type: region.type,
          polygon_coordinates: originalCoordinates,
          estimated_dimensions: {
            width,
            height,
            depth,
            area_sq_ft: area,
            railing_length_ft:
              measurement.railingLength === ""
                ? null
                : Number(measurement.railingLength),
            unit: "ft",
            area_unit: "sq ft",
            measurement_method: measurement.measurementMethod,
            confidence: measurement.confidence,
            assumption: measurement.assumption,
            is_cladding: measurement.isCladding,
            is_confirmed: measurement.isConfirmed,
            reference,
          },
        };
      });

      await api.post(
        `/api/projects/${uploadedProject.project_id}/regions`,
        {
          regions,
          is_confirmed: true,
        }
      );

      onContinue();
    } catch (error) {
      console.error("Error saving regions and measurements:", error);

      setSaveError(
        error.response?.data?.detail ||
          "Unable to save regions and measurements. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const summary = calculateSummary();

  const openingAreaExceedsGross =
    summary.openingArea > summary.grossWallArea;

  return (
    <main className="screen-container">
      <header className="screen-header">
        <button onClick={onBack}>← Back</button>

        <p className="eyebrow">STEP 02</p>

        <h1>Building Region Identification</h1>

        <p>
          Draw polygon outlines around the building sections
          you want to identify.
        </p>
      </header>

      <section className="region-editor">
        <div className="region-editor-header">
          <div>
            <h2>House Image Editor</h2>
            <p>
              Click on the photograph to add polygon points.
              Place at least three points to finish a region.
            </p>
          </div>
        </div>

        <div
          style={{
            width: "100%",
            overflowX: "auto",
            background: "#171717",
            borderRadius: "12px",
            padding: "12px",
          }}
        >
          {imageLoading && uploadedProject?.image?.image_url && (
            <p>Loading house photograph...</p>
          )}

          {!uploadedProject?.image?.image_url && (
            <p role="alert">No uploaded house photograph found.</p>
          )}

          {imageError && uploadedProject?.image?.image_url && (
            <p role="alert">{imageError}</p>
          )}

          {houseImage && imageBounds && (
            <Stage
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              onClick={handleCanvasClick}
              style={{
                background: "#252525",
                margin: "0 auto",
                cursor: "crosshair",
              }}
            >
              <Layer>
                <KonvaImage
                  image={houseImage}
                  x={imageBounds.x}
                  y={imageBounds.y}
                  width={imageBounds.width}
                  height={imageBounds.height}
                />

                {completedPolygons.map((region) => {
                  const isSelected = selectedRegionId === region.id;

                  return (
                    <Line
                      key={region.id}
                      points={region.points}
                      closed
                      stroke={isSelected ? "#facc15" : "#38bdf8"}
                      strokeWidth={isSelected ? 4 : 3}
                      fill={
                        isSelected
                          ? "rgba(250, 204, 21, 0.25)"
                          : "rgba(56, 189, 248, 0.18)"
                      }
                      onClick={(event) => {
                        event.cancelBubble = true;
                        setSelectedRegionId(region.id);
                      }}
                    />
                  );
                })}

                {completedPolygons.map((region) => {
                  const label = region.type
                    ? `${region.id} - ${region.type}`
                    : region.id;

                  const centerX =
                    region.points
                      .filter((_, index) => index % 2 === 0)
                      .reduce((sum, x) => sum + x, 0) /
                    (region.points.length / 2);

                  const centerY =
                    region.points
                      .filter((_, index) => index % 2 !== 0)
                      .reduce((sum, y) => sum + y, 0) /
                    (region.points.length / 2);

                  return (
                    <Text
                      key={`label-${region.id}`}
                      x={centerX}
                      y={centerY}
                      text={label}
                      fontSize={16}
                      fontStyle="bold"
                      fill="#ffffff"
                      stroke="#000000"
                      strokeWidth={0.5}
                      align="center"
                      offsetX={label.length * 4}
                      offsetY={8}
                      onClick={(event) => {
                        event.cancelBubble = true;
                        setSelectedRegionId(region.id);
                      }}
                    />
                  );
                })}

                {completedPolygons
                  .filter((region) => region.id === selectedRegionId)
                  .map((region) =>
                    region.points.map((_, index) => {
                      if (index % 2 !== 0) return null;

                      const pointIndex = index;

                      return (
                        <Circle
                          key={`${region.id}-point-${pointIndex}`}
                          x={region.points[pointIndex]}
                          y={region.points[pointIndex + 1]}
                          radius={7}
                          fill="#facc15"
                          stroke="#ffffff"
                          strokeWidth={2}
                          draggable={!isConfirmed}
                          onMouseDown={(event) => {
                            event.cancelBubble = true;
                          }}
                          onTouchStart={(event) => {
                            event.cancelBubble = true;
                          }}
                          onDragMove={(event) => {
                            const { x, y } = event.target.position();

                            setCompletedPolygons((previousRegions) =>
                              previousRegions.map((item) => {
                                if (item.id !== region.id) return item;

                                const updatedPoints = [...item.points];
                                updatedPoints[pointIndex] = x;
                                updatedPoints[pointIndex + 1] = y;

                                return {
                                  ...item,
                                  points: updatedPoints,
                                };
                              })
                            );
                          }}
                        />
                      );
                    })
                  )}

                {currentPoints.length >= 2 && (
                  <Line
                    points={currentPoints}
                    stroke="#facc15"
                    strokeWidth={3}
                    lineCap="round"
                    lineJoin="round"
                  />
                )}

                {currentPoints.map((_, index) => {
                  if (index % 2 !== 0) return null;

                  return (
                    <Circle
                      key={index}
                      x={currentPoints[index]}
                      y={currentPoints[index + 1]}
                      radius={5}
                      fill="#facc15"
                      stroke="#ffffff"
                      strokeWidth={1}
                    />
                  );
                })}
              </Layer>
            </Stage>
          )}
        </div>

        <div className="region-editor-controls">
          {selectedRegionId && (
            <div>
              <label htmlFor="region-type">Region Type:</label>

              <select
                id="region-type"
                value={
                  completedPolygons.find(
                    (region) => region.id === selectedRegionId
                  )?.type || ""
                }
                disabled={isConfirmed}
                onChange={(event) => {
                  const newType = event.target.value;

                  setCompletedPolygons((previousRegions) =>
                    previousRegions.map((region) =>
                      region.id === selectedRegionId
                        ? { ...region, type: newType }
                        : region
                    )
                  );
                }}
              >
                <option value="">Select region type</option>

                {REGION_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          )}

          <p>Points placed: {currentPoints.length / 2}</p>
          <p>Completed regions: {completedPolygons.length}</p>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={undoLastPoint}
              disabled={currentPoints.length === 0 || isConfirmed}
            >
              Undo Last Point
            </button>

            <button
              type="button"
              onClick={clearCurrentPolygon}
              disabled={currentPoints.length === 0 || isConfirmed}
            >
              Clear Current Polygon
            </button>

            <button
              type="button"
              onClick={finishPolygon}
              disabled={currentPoints.length < 6 || isConfirmed}
            >
              Finish Polygon
            </button>

            <button
              type="button"
              onClick={deleteSelectedRegion}
              disabled={!selectedRegionId || isConfirmed}
            >
              Delete Selected Region
            </button>

            {!isConfirmed ? (
              <button
                type="button"
                onClick={confirmRegions}
                disabled={completedPolygons.length === 0}
              >
                Confirm Regions
              </button>
            ) : (
              <button type="button" onClick={editRegions}>
                Edit Regions
              </button>
            )}
          </div>
        </div>

        {isConfirmed && (
          <p role="status" style={{ color: "green", fontWeight: "bold" }}>
            Regions confirmed successfully. Select "Edit Regions" if you
            need to make changes.
          </p>
        )}

        <div className="region-instructions">
          <h3>How to draw a region</h3>
          <ol>
            <li>Click around the boundary of a building section.</li>
            <li>Place at least three points.</li>
            <li>Click Finish Polygon to complete the outline.</li>
            <li>Repeat for another building section.</li>
          </ol>
        </div>
      </section>

      {isConfirmed && (
        <section
          style={{
            marginTop: "28px",
            padding: "24px",
            border: "1px solid #d1d5db",
            borderRadius: "12px",
          }}
        >
          <h2>Step 08 – Building Surface Measurements</h2>

          <p>
            Enter a known real-world measurement to establish a reference
            scale. You can then edit the estimated dimensions for each region.
            All dimensions are in feet.
          </p>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "16px",
              marginTop: "20px",
            }}
          >
            <div>
              <label htmlFor="reference-region">Reference region</label>
              <select
                id="reference-region"
                value={referenceRegionId}
                onChange={(event) => {
                  setReferenceRegionId(event.target.value);
                  setMeasurementSuccess("");
                  setMeasurementError("");
                }}
                style={{ display: "block", width: "100%", padding: "9px" }}
              >
                <option value="">Select a region</option>
                {completedPolygons.map((region) => (
                  <option key={region.id} value={region.id}>
                    {region.id} – {region.type || "Unlabelled"}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="reference-width">
                Known real-world width (ft)
              </label>
              <input
                id="reference-width"
                type="number"
                min="0.01"
                step="0.01"
                value={referenceWidth}
                onChange={(event) => {
                  setReferenceWidth(event.target.value);
                  setMeasurementSuccess("");
                  setMeasurementError("");
                }}
                placeholder="Example: 3"
                style={{ display: "block", width: "100%", padding: "9px" }}
              />
            </div>
          </div>

          {scale !== null && (
            <p style={{ marginTop: "12px" }}>
              Reference scale:{" "}
              <strong>{scale.toFixed(4)} ft per canvas pixel</strong>
            </p>
          )}

          <p style={{ fontSize: "14px", color: "#666" }}>
            Example: if a door region is 120 pixels wide and its actual width
            is 3 ft, the reference scale is 0.025 ft per pixel. This is an
            approximate reference and may not apply accurately to surfaces at
            different depths or orientations.
          </p>

          <button
            type="button"
            onClick={handleApplyReferenceScale}
            style={{ marginTop: "12px" }}
          >
            Fill Empty Dimensions Using Reference
          </button>

          {measurementError && (
            <p role="alert" style={{ color: "red" }}>
              {measurementError}
            </p>
          )}

          {measurementSuccess && (
            <p role="status" style={{ color: "green" }}>
              {measurementSuccess}
            </p>
          )}

          <h3 style={{ marginTop: "28px" }}>Region Measurements</h3>

          {completedPolygons.map((region) => {
            const measurement = getMeasurement(region.id);
            const area = calculateRegionArea(region, measurement);

            return (
              <div
                key={region.id}
                style={{
                  padding: "18px",
                  marginTop: "16px",
                  border: "1px solid #d1d5db",
                  borderRadius: "10px",
                  background: "#fafafa",
                  color: "#222",
                }}
              >
                <h4>
                  {region.id} – {region.type}
                </h4>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(180px, 1fr))",
                    gap: "12px",
                  }}
                >
                  <div>
                    <label htmlFor={`${region.id}-width`}>Width (ft)</label>
                    <input
                      id={`${region.id}-width`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={measurement.width}
                      onChange={(event) =>
                        updateMeasurement(
                          region.id,
                          "width",
                          event.target.value
                        )
                      }
                      style={{ display: "block", width: "100%", padding: "8px" }}
                    />
                  </div>

                  <div>
                    <label htmlFor={`${region.id}-height`}>Height (ft)</label>
                    <input
                      id={`${region.id}-height`}
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={measurement.height}
                      onChange={(event) =>
                        updateMeasurement(
                          region.id,
                          "height",
                          event.target.value
                        )
                      }
                      style={{ display: "block", width: "100%", padding: "8px" }}
                    />
                  </div>

                  {region.type === "Pillar" && (
                    <div>
                      <label htmlFor={`${region.id}-depth`}>
                        Pillar depth (ft)
                      </label>
                      <input
                        id={`${region.id}-depth`}
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={measurement.depth}
                        onChange={(event) =>
                          updateMeasurement(
                            region.id,
                            "depth",
                            event.target.value
                          )
                        }
                        style={{ display: "block", width: "100%", padding: "8px" }}
                      />
                    </div>
                  )}

                  {(region.type === "Balcony" ||
                    region.type === "Gate Area") && (
                    <div>
                      <label htmlFor={`${region.id}-railing`}>
                        Railing length (ft)
                      </label>
                      <input
                        id={`${region.id}-railing`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={measurement.railingLength}
                        onChange={(event) =>
                          updateMeasurement(
                            region.id,
                            "railingLength",
                            event.target.value
                          )
                        }
                        style={{ display: "block", width: "100%", padding: "8px" }}
                      />
                    </div>
                  )}
                </div>

                <p style={{ marginTop: "12px" }}>
                  Estimated area: <strong>{area.toFixed(2)} sq ft</strong>
                </p>

                <div style={{ marginTop: "12px" }}>
                  <label htmlFor={`${region.id}-method`}>
                    Measurement method
                  </label>
                  <select
                    id={`${region.id}-method`}
                    value={measurement.measurementMethod}
                    onChange={(event) =>
                      updateMeasurement(
                        region.id,
                        "measurementMethod",
                        event.target.value
                      )
                    }
                    style={{ display: "block", width: "100%", padding: "8px" }}
                  >
                    {MEASUREMENT_METHOD_OPTIONS.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginTop: "12px" }}>
                  <label htmlFor={`${region.id}-assumption`}>
                    Assumption / measurement notes
                  </label>
                  <textarea
                    id={`${region.id}-assumption`}
                    rows={2}
                    value={measurement.assumption}
                    onChange={(event) =>
                      updateMeasurement(
                        region.id,
                        "assumption",
                        event.target.value
                      )
                    }
                    placeholder="Describe the reference or assumption used."
                    style={{ display: "block", width: "100%", padding: "8px" }}
                  />
                </div>

                {(region.type === "Balcony" ||
                  region.type === "Pillar") && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginTop: "12px",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={measurement.isCladding}
                      onChange={(event) =>
                        updateMeasurement(
                          region.id,
                          "isCladding",
                          event.target.checked
                        )
                      }
                    />
                    Include this region in total cladding area
                  </label>
                )}

                <p style={{ fontSize: "13px", color: "#555" }}>
                  Confidence: {measurement.confidence}
                </p>

                <button
                  type="button"
                  onClick={() => confirmMeasurement(region.id)}
                  style={{ marginTop: "10px" }}
                >
                  {measurement.isConfirmed
                    ? "Update Measurement Confirmation"
                    : "Confirm Measurement"}
                </button>

                {measurement.isConfirmed && (
                  <span
                    style={{
                      marginLeft: "10px",
                      color: "green",
                      fontWeight: "bold",
                    }}
                  >
                    Confirmed
                  </span>
                )}
              </div>
            );
          })}

          <h3 style={{ marginTop: "28px" }}>Measurement Summary</h3>

          {openingAreaExceedsGross && (
            <p
              role="alert"
              style={{
                marginTop: "12px",
                padding: "12px",
                border: "1px solid #dc2626",
                borderRadius: "8px",
                color: "#b91c1c",
                background: "#fef2f2",
              }}
            >
              Warning: Your total window and door area exceeds your gross wall
              area. Please review the region widths and heights before
              continuing. The net paintable wall area will be zero until this
              is corrected.
            </p>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
            }}
          >
            {[
              ["Gross wall area", summary.grossWallArea, "sq ft"],
              ["Openings deduction", summary.openingArea, "sq ft"],
              ["Net wall area", summary.netWallArea, "sq ft"],
              ["Balcony area", summary.balconyArea, "sq ft"],
              ["Pillar surface area", summary.pillarArea, "sq ft"],
              ["Railing length", summary.railingLength, "ft"],
              ["Total cladding area", summary.claddingArea, "sq ft"],
            ].map(([label, value, unit]) => (
              <div
                key={label}
                style={{
                  padding: "14px",
                  border: "1px solid #d1d5db",
                  borderRadius: "8px",
                }}
              >
                <p style={{ fontSize: "13px", color: "#666" }}>{label}</p>
                <strong>
                  {value.toFixed(2)} {unit}
                </strong>
              </div>
            ))}
          </div>

          <p style={{ marginTop: "18px", fontSize: "13px", color: "#666" }}>
            Wall area is calculated by subtracting the areas of marked window
            and door regions from the gross wall area. Pillar area uses the
            four-side rectangular perimeter multiplied by height. This assumes
            all four pillar faces are exposed. Cladding includes only balcony
            and pillar regions explicitly selected above. Avoid selecting
            overlapping regions to prevent double counting.
          </p>

          <p style={{ fontSize: "13px", color: "#666" }}>
            These are approximate planning estimates based on the supplied
            photograph and entered dimensions. They are not certified
            construction measurements.
          </p>
        </section>
      )}

      {saveError && (
        <p role="alert" style={{ color: "red" }}>
          {saveError}
        </p>
      )}

      <button
        onClick={handleContinue}
        disabled={!isConfirmed || isSaving}
      >
        {isSaving ? "Saving Measurements..." : "Continue →"}
      </button>
    </main>
  );
}

export default RegionIdentification;
