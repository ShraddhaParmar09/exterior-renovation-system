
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

  const CANVAS_WIDTH = 900;
  const CANVAS_HEIGHT = 600;

  useEffect(() => {
    const imageUrl = uploadedProject?.image?.image_url;

    if (!imageUrl) {
      return;
    }

    const image = new window.Image();

    image.onload = () => {
      const scale = Math.min(
        CANVAS_WIDTH / image.width,
        CANVAS_HEIGHT / image.height
      );

      const width = image.width * scale;
      const height = image.height * scale;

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

    if (imageUrl) {
      image.src = imageUrl;
    }

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [uploadedProject]);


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
          };
        });

        setCompletedPolygons(restoredRegions);
        setCurrentPoints([]);
        setSelectedRegionId(null);

        setIsConfirmed(
          restoredRegions.length > 0 &&
          savedRegions.every((region) => region.is_confirmed)
        );
      } catch (error) {
        console.error("Error loading saved regions:", error);

        if (isActive) {
          setSaveError(
            "Unable to load previously saved regions."
          );
        }
      }
    };

    loadSavedRegions();

    return () => {
      isActive = false;
    };
  }, [uploadedProject, imageBounds]);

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
    if (isConfirmed) return;
    if (currentPoints.length < 6) {
      return;
    }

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
    if (isConfirmed) return;
    if (!selectedRegionId) return;

    setCompletedPolygons((previousRegions) =>
      previousRegions.filter(
        (region) => region.id !== selectedRegionId
      )
    );

    setSelectedRegionId(null);
  };

  const confirmRegions = () => {
    if (completedPolygons.length === 0) {
      setImageError("Please draw at least one region before confirming.");
      return;
    }

    const unlabelledRegion = completedPolygons.find((region) => !region.type);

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

    setIsSaving(true);
    setSaveError("");

    try {
      const imageWidth = uploadedProject.image.width;
      const imageHeight = uploadedProject.image.height;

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

        return {
          region_id: region.id,
          region_type: region.type,
          polygon_coordinates: originalCoordinates,
          estimated_dimensions: null,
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
      console.error("Error saving regions:", error);

      setSaveError(
        error.response?.data?.detail ||
          "Unable to save regions. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const regionTypes = [
    "Main Wall",
    "Window",
    "Balcony",
    "Pillar",
    "Parapet Wall",
    "Gate Area",
    "Roof Edge",
  ];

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
          {imageLoading && <p>Loading house photograph...</p>}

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

                {regionTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p>
            Points placed: {currentPoints.length / 2}
          </p>

          <p>
            Completed regions: {completedPolygons.length}
          </p>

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
              disabled={currentPoints.length === 0}
            >
              Clear Current Polygon
            </button>

            <button
              type="button"
              onClick={finishPolygon}
              disabled={currentPoints.length < 6}
            >
              Finish Polygon
            </button>

            <button
              type="button"
              onClick={deleteSelectedRegion}
              disabled={!selectedRegionId}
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
            <button
              type="button"
              onClick={editRegions}
            >
              Edit Regions
            </button>
          )}
          </div>
        </div>

        {isConfirmed && (
          <p role="status" style={{ color: "green", fontWeight: "bold" }}>
            Regions confirmed successfully. Select "Edit Regions" if you need to make changes.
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

      {saveError && (
        <p role="alert" style={{ color: "red" }}>
          {saveError}
        </p>
      )}

      <button
        onClick={handleContinue}
        disabled={!isConfirmed || isSaving}
      >
        {isSaving ? "Saving Regions..." : "Continue →"}
      </button>
    </main>
  );
}

export default RegionIdentification;
