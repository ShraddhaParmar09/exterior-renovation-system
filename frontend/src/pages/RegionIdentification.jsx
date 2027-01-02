import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
} from "react-konva";
import api from "../services/api";
import { formatNumber, getErrorMessage } from "../utils/formatters";
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconCheckCircle,
  IconClose,
  IconEdit,
  IconPolygon,
  IconRuler,
  IconTrash,
  IconUndo,
} from "../components/Icons";
import EmptyState from "../components/EmptyState";
import MetricCard from "../components/MetricCard";
import StatusBadge from "../components/StatusBadge";
import "./RegionIdentification.css";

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

const REGION_COLORS = {
  "Main Wall": { stroke: "#0f4c5c", fill: "rgba(15, 76, 92, 0.22)" },
  Window: { stroke: "#2563eb", fill: "rgba(37, 99, 235, 0.22)" },
  Door: { stroke: "#b45309", fill: "rgba(180, 83, 9, 0.22)" },
  Balcony: { stroke: "#0d9488", fill: "rgba(13, 148, 136, 0.22)" },
  Pillar: { stroke: "#6d28d9", fill: "rgba(109, 40, 217, 0.20)" },
  "Parapet Wall": { stroke: "#475569", fill: "rgba(71, 85, 105, 0.24)" },
  "Gate Area": { stroke: "#be123c", fill: "rgba(190, 18, 60, 0.20)" },
  "Roof Edge": { stroke: "#4d7c0f", fill: "rgba(77, 124, 15, 0.22)" },
  unlabelled: { stroke: "#d97706", fill: "rgba(217, 119, 6, 0.22)" },
};

const MEASUREMENT_METHOD_OPTIONS = [
  "Manual measurement",
  "Reference-based estimate",
  "Assumption",
];

const EMPTY_MEASUREMENT = {
  width: "",
  height: "",
  depth: "",
  railingLength: "",
  measurementMethod: "Manual measurement",
  confidence: "User measured",
  assumption: "",
  isCladding: false,
  isConfirmed: false,
};

const CANVAS_PADDING = 16;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getRegionColor(type) {
  return REGION_COLORS[type] || REGION_COLORS.unlabelled;
}

function getPolygonBounds(points) {
  const xs = [];
  const ys = [];
  for (let i = 0; i < points.length; i += 2) {
    xs.push(points[i]);
    ys.push(points[i + 1]);
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

function getMeasurementFromState(state, regionId) {
  return state[regionId] || EMPTY_MEASUREMENT;
}

function getInitialMeasurement(region) {
  const saved = region.measurement || {};

  return {
    width: saved.width ?? "",
    height: saved.height ?? "",
    depth: saved.depth ?? "",
    railingLength: saved.railing_length_ft ?? saved.railing_length ?? "",
    measurementMethod: saved.measurement_method || "Manual measurement",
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

function buildPolygonSnapshot(polygons, measurementsMap, confirmed) {
  return JSON.stringify({
    confirmed,
    polygons: polygons.map((p) => ({
      id: p.id,
      type: p.type,
      points: p.points.map((v) => Math.round(v * 100) / 100),
      m: getMeasurementFromState(measurementsMap, p.id),
    })),
  });
}

function RegionIdentification({
  onBack,
  onContinue,
  uploadedProject,
  onNotify,
}) {
  const viewportRef = useRef(null);
  const measurementsSectionRef = useRef(null);
  const [stageWidth, setStageWidth] = useState(820);

  const [houseImage, setHouseImage] = useState(null);
  const [imageLoading, setImageLoading] = useState(
    Boolean(uploadedProject?.image?.image_url)
  );
  const [imageError, setImageError] = useState("");
  const [regionsLoading, setRegionsLoading] = useState(false);

  // Polygons are stored in ORIGINAL IMAGE PIXEL coordinates so
  // resizing the canvas never introduces rounding or drift.
  const [currentPoints, setCurrentPoints] = useState([]);
  const [completedPolygons, setCompletedPolygons] = useState([]);
  const [selectedRegionId, setSelectedRegionId] = useState(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [savedSnapshot, setSavedSnapshot] = useState("");

  const [referenceRegionId, setReferenceRegionId] = useState("");
  const [referenceWidth, setReferenceWidth] = useState("");
  const [measurements, setMeasurements] = useState({});

  const [measurementError, setMeasurementError] = useState("");
  const [measurementSuccess, setMeasurementSuccess] = useState("");
  const [regionValidationError, setRegionValidationError] = useState("");
  const [hoverStartPoint, setHoverStartPoint] = useState(false);

  const imageWidth = uploadedProject?.image?.width || houseImage?.naturalWidth || 0;
  const imageHeight = uploadedProject?.image?.height || houseImage?.naturalHeight || 0;
  const hasImageUrl = Boolean(uploadedProject?.image?.image_url);

  // Observe responsive canvas viewport width
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;

    const updateWidth = () => {
      const nextWidth = Math.floor(element.clientWidth);
      if (nextWidth > 0) {
        setStageWidth(nextWidth);
      }
    };

    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    updateWidth();

    return () => observer.disconnect();
  }, []);

  // Load house photograph
  useEffect(() => {
    const imageUrl = uploadedProject?.image?.image_url;
    if (!imageUrl) {
      return undefined;
    }

    let active = true;
    const image = new window.Image();

    image.onload = () => {
      if (!active) return;
      setHouseImage(image);
      setImageLoading(false);
      setImageError("");
    };

    image.onerror = () => {
      if (!active) return;
      setHouseImage(null);
      setImageLoading(false);
      setImageError("Unable to load the uploaded house photograph.");
    };

    image.src = imageUrl;

    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [uploadedProject]);

  // Restore saved regions & measurements in original image coordinates
  // (intentionally keeping reference region / width blank per session).
  useEffect(() => {
    if (!uploadedProject?.project_id) {
      return undefined;
    }

    let isActive = true;

    const loadSavedRegions = async () => {
      setRegionsLoading(true);
      setSaveError("");

      try {
        const response = await api.get(
          `/api/projects/${uploadedProject.project_id}/regions`
        );

        if (!isActive) return;

        const savedRegions = response.data.regions || [];

        const restoredRegions = savedRegions.map((region) => ({
          id: region.region_id,
          type: region.region_type,
          points: region.polygon_coordinates.map(Number),
          measurement: region.estimated_dimensions || null,
        }));

        const restoredMeasurements = Object.fromEntries(
          restoredRegions.map((region) => [
            region.id,
            getInitialMeasurement(region),
          ])
        );

        const restoredConfirmed =
          restoredRegions.length > 0 &&
          savedRegions.every((region) => region.is_confirmed);

        setCompletedPolygons(restoredRegions);
        setCurrentPoints([]);
        setSelectedRegionId(restoredRegions[0]?.id || null);
        setMeasurements(restoredMeasurements);
        setReferenceRegionId("");
        setReferenceWidth("");
        setIsConfirmed(restoredConfirmed);
        setSavedSnapshot(
          buildPolygonSnapshot(
            restoredRegions,
            restoredMeasurements,
            restoredConfirmed
          )
        );
      } catch (error) {
        if (isActive) {
          setSaveError(
            getErrorMessage(error, "Unable to load previously saved regions.")
          );
        }
      } finally {
        if (isActive) {
          setRegionsLoading(false);
        }
      }
    };

    loadSavedRegions();

    return () => {
      isActive = false;
    };
  }, [uploadedProject?.project_id]);

  // Responsive canvas geometry mapping original image pixels <-> canvas pixels
  const canvasLayout = useMemo(() => {
    if (!imageWidth || !imageHeight) {
      return {
        stageWidth: Math.max(stageWidth, 280),
        stageHeight: 420,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        drawWidth: 0,
        drawHeight: 0,
      };
    }

    const safeStageWidth = Math.max(stageWidth, 260);
    const maxHeight = safeStageWidth < 560 ? 380 : 620;
    const minHeight = safeStageWidth < 560 ? 260 : 380;

    const availW = Math.max(safeStageWidth - CANVAS_PADDING * 2, 180);
    const rawScale = availW / imageWidth;
    const naturalDrawH = imageHeight * rawScale;

    let stageHeight = Math.round(
      clamp(naturalDrawH + CANVAS_PADDING * 2, minHeight, maxHeight)
    );
    const availH = Math.max(stageHeight - CANVAS_PADDING * 2, 180);
    const scale = Math.min(availW / imageWidth, availH / imageHeight);

    const drawWidth = imageWidth * scale;
    const drawHeight = imageHeight * scale;

    if (drawHeight + CANVAS_PADDING * 2 < stageHeight && safeStageWidth < 560) {
      stageHeight = Math.round(drawHeight + CANVAS_PADDING * 2);
    }

    return {
      stageWidth: safeStageWidth,
      stageHeight,
      scale,
      offsetX: (safeStageWidth - drawWidth) / 2,
      offsetY: (stageHeight - drawHeight) / 2,
      drawWidth,
      drawHeight,
    };
  }, [stageWidth, imageWidth, imageHeight]);

  const toCanvas = useCallback(
    (imgX, imgY) => ({
      x: canvasLayout.offsetX + imgX * canvasLayout.scale,
      y: canvasLayout.offsetY + imgY * canvasLayout.scale,
    }),
    [canvasLayout]
  );

  const toImage = useCallback(
    (canvasX, canvasY) => ({
      x: (canvasX - canvasLayout.offsetX) / canvasLayout.scale,
      y: (canvasY - canvasLayout.offsetY) / canvasLayout.scale,
    }),
    [canvasLayout]
  );

  const pointsToCanvas = useCallback(
    (imgPoints) => {
      const out = [];
      for (let i = 0; i < imgPoints.length; i += 2) {
        out.push(
          canvasLayout.offsetX + imgPoints[i] * canvasLayout.scale,
          canvasLayout.offsetY + imgPoints[i + 1] * canvasLayout.scale
        );
      }
      return out;
    },
    [canvasLayout]
  );

  const currentSnapshot = useMemo(
    () => buildPolygonSnapshot(completedPolygons, measurements, isConfirmed),
    [completedPolygons, measurements, isConfirmed]
  );

  const hasUnsavedChanges = useMemo(() => {
    if (!savedSnapshot) {
      return completedPolygons.length > 0;
    }
    return currentSnapshot !== savedSnapshot;
  }, [savedSnapshot, currentSnapshot, completedPolygons.length]);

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
    setSaveSuccess("");
  };

  // Scale in ft per ORIGINAL image pixel (responsive-invariant!)
  const scale = useMemo(() => {
    if (!referenceRegionId || referenceWidth.trim() === "") {
      return null;
    }

    const referenceRegion = completedPolygons.find(
      (region) => region.id === referenceRegionId
    );
    if (!referenceRegion) return null;

    const refBounds = getPolygonBounds(referenceRegion.points);
    const knownWidth = Number(referenceWidth);

    if (
      !Number.isFinite(knownWidth) ||
      knownWidth <= 0 ||
      refBounds.width <= 0
    ) {
      return null;
    }

    return knownWidth / refBounds.width;
  }, [referenceRegionId, referenceWidth, completedPolygons]);

  const finishPolygon = useCallback(() => {
    if (isConfirmed || currentPoints.length < 6) return;

    const nextNumber =
      completedPolygons.reduce((maxId, region) => {
        const numeric = Number(String(region.id).replace(/^R/i, ""));
        return Number.isFinite(numeric) ? Math.max(maxId, numeric) : maxId;
      }, 0) + 1;

    const newId = `R${nextNumber}`;

    setCompletedPolygons((previous) => [
      ...previous,
      { id: newId, type: "", points: currentPoints },
    ]);
    setSelectedRegionId(newId);
    setCurrentPoints([]);
    setHoverStartPoint(false);
    setRegionValidationError("");
    setSaveSuccess("");
  }, [isConfirmed, currentPoints, completedPolygons]);

  const undoLastPoint = useCallback(() => {
    if (isConfirmed) return;
    setCurrentPoints((previous) => previous.slice(0, -2));
    setHoverStartPoint(false);
  }, [isConfirmed]);

  const clearCurrentPolygon = useCallback(() => {
    if (isConfirmed) return;
    setCurrentPoints([]);
    setHoverStartPoint(false);
  }, [isConfirmed]);

  const deleteSelectedRegion = useCallback(() => {
    if (isConfirmed || !selectedRegionId) return;

    setCompletedPolygons((previous) =>
      previous.filter((region) => region.id !== selectedRegionId)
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
    setRegionValidationError("");
    setSaveSuccess("");
  }, [isConfirmed, selectedRegionId, referenceRegionId]);

  // Helpful keyboard shortcuts (ignoring inputs/selects/textareas)
  useEffect(() => {
    const handleKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        return;
      }

      if (isConfirmed) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        if (currentPoints.length > 0) {
          event.preventDefault();
          undoLastPoint();
        }
      } else if (event.key === "Escape" && currentPoints.length > 0) {
        event.preventDefault();
        clearCurrentPolygon();
      } else if (event.key === "Enter" && currentPoints.length >= 6) {
        event.preventDefault();
        finishPolygon();
      } else if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selectedRegionId &&
        currentPoints.length === 0
      ) {
        event.preventDefault();
        deleteSelectedRegion();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isConfirmed,
    currentPoints.length,
    selectedRegionId,
    undoLastPoint,
    clearCurrentPolygon,
    finishPolygon,
    deleteSelectedRegion,
  ]);

  const handleCanvasClick = (event) => {
    if (isConfirmed || !imageWidth || !imageHeight) return;

    const stage = event.target.getStage();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const insideImage =
      pointer.x >= canvasLayout.offsetX &&
      pointer.x <= canvasLayout.offsetX + canvasLayout.drawWidth &&
      pointer.y >= canvasLayout.offsetY &&
      pointer.y <= canvasLayout.offsetY + canvasLayout.drawHeight;

    if (!insideImage) return;

    const rawImg = toImage(pointer.x, pointer.y);
    const clampedX = clamp(rawImg.x, 0, imageWidth);
    const clampedY = clamp(rawImg.y, 0, imageHeight);

    // Clicking near the starting point closes the polygon when >= 3 vertices exist
    if (currentPoints.length >= 6) {
      const startCanvas = toCanvas(currentPoints[0], currentPoints[1]);
      const dist = Math.hypot(
        pointer.x - startCanvas.x,
        pointer.y - startCanvas.y
      );
      if (dist <= 13) {
        finishPolygon();
        return;
      }
    }

    setCurrentPoints((previous) => [...previous, clampedX, clampedY]);
    setRegionValidationError("");
  };

  const handleVertexDragBound = (pos) => ({
    x: clamp(
      pos.x,
      canvasLayout.offsetX,
      canvasLayout.offsetX + canvasLayout.drawWidth
    ),
    y: clamp(
      pos.y,
      canvasLayout.offsetY,
      canvasLayout.offsetY + canvasLayout.drawHeight
    ),
  });

  const handleApplyReferenceScale = () => {
    if (!scale) {
      setMeasurementError(
        "Select a reference region and enter its real-world width before applying the scale."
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
      "Reference-based estimates filled into empty fields. Review and confirm each region."
    );
  };

  const confirmRegions = () => {
    if (completedPolygons.length === 0) {
      setRegionValidationError("Draw at least one polygon region before confirming.");
      return;
    }

    if (currentPoints.length > 0) {
      setRegionValidationError(
        "Finish or clear your active polygon before confirming regions."
      );
      return;
    }

    const unlabelledRegion = completedPolygons.find((region) => !region.type);

    if (unlabelledRegion) {
      setSelectedRegionId(unlabelledRegion.id);
      setRegionValidationError(
        `Assign a region type to ${unlabelledRegion.id} before confirming.`
      );
      return;
    }

    setRegionValidationError("");
    setIsConfirmed(true);
    setSaveSuccess("");

    setTimeout(() => {
      measurementsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
  };

  const editRegions = () => {
    setIsConfirmed(false);
    setMeasurementError("");
    setMeasurementSuccess("");
    setSaveSuccess("");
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
      setSelectedRegionId(regionId);
      setMeasurementError(
        `${regionId}: Enter valid width and height values greater than zero.`
      );
      return;
    }

    const region = completedPolygons.find((item) => item.id === regionId);

    if (region?.type === "Pillar") {
      const depth = Number(measurement.depth);

      if (
        measurement.depth === "" ||
        !Number.isFinite(depth) ||
        depth <= 0
      ) {
        setSelectedRegionId(regionId);
        setMeasurementError(
          `${regionId}: Enter a valid pillar depth greater than zero.`
        );
        return;
      }
    }

    if (
      measurement.measurementMethod === "Assumption" &&
      !measurement.assumption.trim()
    ) {
      setSelectedRegionId(regionId);
      setMeasurementError(
        `${regionId}: Describe the assumption used for this measurement.`
      );
      return;
    }

    let confidence = "User measured";
    if (measurement.measurementMethod === "Reference-based estimate") {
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
          `Confirm the measurement for ${region.id} before saving.`
        );
        return false;
      }
    }

    return true;
  };

  const saveRegionsToBackend = async ({ advanceAfterSave }) => {
    if (!isConfirmed || isSaving) return;

    if (
      !uploadedProject?.project_id ||
      !imageWidth ||
      !imageHeight
    ) {
      setSaveError("Project or image information is missing.");
      return;
    }

    setMeasurementError("");
    setSaveError("");
    setSaveSuccess("");

    if (!validateMeasurements()) {
      return;
    }

    setIsSaving(true);

    try {
      const reference = scale
        ? {
            region_id: referenceRegionId,
            known_width: Number(referenceWidth),
            scale_ft_per_pixel: scale,
            unit: "ft",
          }
        : null;

      const regions = completedPolygons.map((region) => {
        // Clamp defensively so coordinates are guaranteed inside image bounds
        const safeCoords = [];
        for (let i = 0; i < region.points.length; i += 2) {
          safeCoords.push(
            clamp(region.points[i], 0, imageWidth),
            clamp(region.points[i + 1], 0, imageHeight)
          );
        }

        const measurement = getMeasurement(region.id);
        const width = Number(measurement.width);
        const height = Number(measurement.height);
        const depth =
          measurement.depth === "" ? null : Number(measurement.depth);
        const area = calculateRegionArea(region, measurement);

        return {
          region_id: region.id,
          region_type: region.type,
          polygon_coordinates: safeCoords,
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

      setSavedSnapshot(
        buildPolygonSnapshot(completedPolygons, measurements, true)
      );
      setSaveSuccess("Regions, masks, and measurements saved.");
      onNotify?.("Regions, masks, and measurements saved.", "success");

      if (advanceAfterSave) {
        onContinue();
      }
    } catch (error) {
      setSaveError(
        getErrorMessage(
          error,
          "Unable to save regions and measurements. Please try again."
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const summary = useMemo(() => {
    let grossWallArea = 0;
    let openingArea = 0;
    let balconyArea = 0;
    let pillarArea = 0;
    let railingLength = 0;
    let claddingArea = 0;

    completedPolygons.forEach((region) => {
      const measurement = getMeasurementFromState(measurements, region.id);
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
  }, [completedPolygons, measurements]);

  const confirmedMeasurementCount = useMemo(
    () =>
      completedPolygons.filter(
        (region) => getMeasurementFromState(measurements, region.id).isConfirmed
      ).length,
    [completedPolygons, measurements]
  );

  const selectedRegion = completedPolygons.find(
    (region) => region.id === selectedRegionId
  );

  const usedTypes = useMemo(() => {
    const set = new Set(completedPolygons.map((r) => r.type || "unlabelled"));
    return Array.from(set);
  }, [completedPolygons]);

  const openingAreaExceedsGross = summary.openingArea > summary.grossWallArea;
  const unlabelledCount = completedPolygons.filter((r) => !r.type).length;

  const activeCanvasPoints = useMemo(
    () => pointsToCanvas(currentPoints),
    [currentPoints, pointsToCanvas]
  );

  return (
    <main className="page-shell region-page">
      <header className="screen-header region-header">
        <div>
          <span className="eyebrow">Step 2 of 6</span>
          <h1>Building Regions &amp; Measurements</h1>
          <p>
            Outline building sections directly on the photograph, assign a
            surface type to each polygon, confirm your regions, and record
            estimated dimensions in feet.
          </p>
        </div>

        <div className="region-header__status">
          {isSaving ? (
            <StatusBadge label="Saving..." tone="info" dot />
          ) : hasUnsavedChanges ? (
            <StatusBadge label="Unsaved changes" tone="warning" dot />
          ) : completedPolygons.length > 0 ? (
            <StatusBadge label="All changes saved" tone="success" dot />
          ) : (
            <StatusBadge label="Draft" tone="neutral" />
          )}

          {isConfirmed && (
            <StatusBadge label="Regions Confirmed" tone="accent" />
          )}
        </div>
      </header>

      {/* Main Studio Annotation Workspace */}
      <section className="region-workspace" aria-label="Region annotation workspace">
        {/* Left: Canvas Toolbar + Responsive Drafting Canvas */}
        <div className="surface-card region-canvas-card">
          <div className="region-toolbar">
            <div className="region-toolbar__group">
              <span className="region-mode-pill">
                <IconPolygon size={14} />
                <span>{isConfirmed ? "Locked" : "Draw Mode"}</span>
              </span>

              {currentPoints.length > 0 && !isConfirmed && (
                <span className="region-point-count tabular-nums">
                  {currentPoints.length / 2} pts placed
                </span>
              )}
            </div>

            <div className="region-toolbar__actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={undoLastPoint}
                disabled={currentPoints.length === 0 || isConfirmed}
                title="Undo last point (Ctrl+Z)"
              >
                <IconUndo size={13} />
                <span>Undo</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={clearCurrentPolygon}
                disabled={currentPoints.length === 0 || isConfirmed}
                title="Clear active outline (Esc)"
              >
                <IconClose size={13} />
                <span>Clear</span>
              </button>

              <button
                type="button"
                className={`btn btn-sm ${
                  currentPoints.length >= 6 && !isConfirmed
                    ? "btn-primary"
                    : "btn-secondary"
                }`}
                onClick={finishPolygon}
                disabled={currentPoints.length < 6 || isConfirmed}
                title="Finish polygon (Enter)"
              >
                <IconCheck size={13} />
                <span>Finish Polygon</span>
              </button>

              {!isConfirmed ? (
                <button
                  type="button"
                  className="btn btn-dark btn-sm"
                  onClick={confirmRegions}
                  disabled={completedPolygons.length === 0}
                >
                  <IconCheckCircle size={13} />
                  <span>Confirm Regions</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={editRegions}
                >
                  <IconEdit size={13} />
                  <span>Edit Regions</span>
                </button>
              )}
            </div>
          </div>

          <div className="region-canvas-viewport" ref={viewportRef}>
            {!hasImageUrl && (
              <div className="region-canvas-state">
                <EmptyState
                  tone="danger"
                  icon={<IconAlertCircle size={22} />}
                  title="No house photograph found"
                  description="Return to Step 1 and upload an exterior photograph before identifying regions."
                  action={
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={onBack}
                    >
                      <IconArrowLeft size={15} />
                      <span>Go to Upload</span>
                    </button>
                  }
                />
              </div>
            )}

            {hasImageUrl && imageLoading && (
              <div className="region-canvas-state region-canvas-loading">
                <div className="spinner spinner--lg" aria-hidden="true" />
                <p>Loading house photograph...</p>
              </div>
            )}

            {hasImageUrl && imageError && !imageLoading && (
              <div className="region-canvas-state">
                <EmptyState
                  tone="danger"
                  icon={<IconAlertTriangle size={22} />}
                  title="Photograph failed to load"
                  description={imageError}
                />
              </div>
            )}

            {hasImageUrl && !imageLoading && !imageError && houseImage && (
              <Stage
                width={canvasLayout.stageWidth}
                height={canvasLayout.stageHeight}
                onClick={handleCanvasClick}
                className={`region-stage ${isConfirmed ? "is-locked" : "is-drawing"}`}
              >
                <Layer>
                  {/* Subtle backdrop border framing the photograph */}
                  <Rect
                    x={canvasLayout.offsetX - 1}
                    y={canvasLayout.offsetY - 1}
                    width={canvasLayout.drawWidth + 2}
                    height={canvasLayout.drawHeight + 2}
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth={1}
                  />

                  <KonvaImage
                    image={houseImage}
                    x={canvasLayout.offsetX}
                    y={canvasLayout.offsetY}
                    width={canvasLayout.drawWidth}
                    height={canvasLayout.drawHeight}
                  />

                  {/* Completed polygon fills & outlines */}
                  {completedPolygons.map((region) => {
                    const isSelected = selectedRegionId === region.id;
                    const palette = getRegionColor(region.type);
                    const cPoints = pointsToCanvas(region.points);

                    return (
                      <Line
                        key={region.id}
                        points={cPoints}
                        closed
                        stroke={isSelected ? "#f59e0b" : palette.stroke}
                        strokeWidth={isSelected ? 3 : 2.25}
                        dash={!region.type ? [6, 4] : undefined}
                        fill={
                          isSelected
                            ? "rgba(245, 158, 11, 0.24)"
                            : palette.fill
                        }
                        hitStrokeWidth={12}
                        onClick={(event) => {
                          event.cancelBubble = true;
                          setSelectedRegionId(region.id);
                        }}
                        onTap={(event) => {
                          event.cancelBubble = true;
                          setSelectedRegionId(region.id);
                        }}
                      />
                    );
                  })}

                  {/* Centered pill-backed region labels (clamped inside image bounds) */}
                  {completedPolygons.map((region) => {
                    const isSelected = selectedRegionId === region.id;
                    const palette = getRegionColor(region.type);
                    const cPoints = pointsToCanvas(region.points);
                    const bounds = getPolygonBounds(cPoints);

                    const labelText = region.type
                      ? `${region.id} · ${region.type}`
                      : `${region.id} · Unlabelled`;
                    const fontSize = canvasLayout.stageWidth < 520 ? 10 : 12;
                    const pillWidth = Math.max(
                      labelText.length * (fontSize * 0.6) + 14,
                      52
                    );
                    const pillHeight = fontSize + 10;

                    const clampedCenterX = clamp(
                      bounds.centerX,
                      canvasLayout.offsetX + pillWidth / 2 + 2,
                      canvasLayout.offsetX +
                        canvasLayout.drawWidth -
                        pillWidth / 2 -
                        2
                    );
                    const clampedCenterY = clamp(
                      bounds.centerY,
                      canvasLayout.offsetY + pillHeight / 2 + 2,
                      canvasLayout.offsetY +
                        canvasLayout.drawHeight -
                        pillHeight / 2 -
                        2
                    );

                    return (
                      <Group
                        key={`label-${region.id}`}
                        x={clampedCenterX - pillWidth / 2}
                        y={clampedCenterY - pillHeight / 2}
                        onClick={(event) => {
                          event.cancelBubble = true;
                          setSelectedRegionId(region.id);
                        }}
                        onTap={(event) => {
                          event.cancelBubble = true;
                          setSelectedRegionId(region.id);
                        }}
                      >
                        <Rect
                          width={pillWidth}
                          height={pillHeight}
                          cornerRadius={4}
                          fill={
                            isSelected
                              ? "rgba(17, 24, 32, 0.92)"
                              : "rgba(17, 24, 32, 0.78)"
                          }
                          stroke={isSelected ? "#f59e0b" : palette.stroke}
                          strokeWidth={1.2}
                        />
                        <Text
                          width={pillWidth}
                          height={pillHeight}
                          text={labelText}
                          fontSize={fontSize}
                          fontStyle="bold"
                          fontFamily="Inter, Arial, sans-serif"
                          fill="#ffffff"
                          align="center"
                          verticalAlign="middle"
                        />
                      </Group>
                    );
                  })}

                  {/* Draggable vertex handles for selected region in Edit Mode (clamped strictly inside image!) */}
                  {!isConfirmed &&
                    completedPolygons
                      .filter((region) => region.id === selectedRegionId)
                      .map((region) =>
                        region.points.map((_, index) => {
                          if (index % 2 !== 0) return null;

                          const canvasPt = toCanvas(
                            region.points[index],
                            region.points[index + 1]
                          );

                          return (
                            <Circle
                              key={`${region.id}-pt-${index}`}
                              x={canvasPt.x}
                              y={canvasPt.y}
                              radius={6}
                              fill="#ffffff"
                              stroke="#f59e0b"
                              strokeWidth={2.5}
                              draggable
                              dragBoundFunc={handleVertexDragBound}
                              onMouseDown={(event) => {
                                event.cancelBubble = true;
                              }}
                              onTouchStart={(event) => {
                                event.cancelBubble = true;
                              }}
                              onDragMove={(event) => {
                                const pos = event.target.position();
                                const imgPt = toImage(pos.x, pos.y);
                                const safeX = clamp(imgPt.x, 0, imageWidth);
                                const safeY = clamp(imgPt.y, 0, imageHeight);

                                setCompletedPolygons((previous) =>
                                  previous.map((item) => {
                                    if (item.id !== region.id) return item;
                                    const updatedPoints = [...item.points];
                                    updatedPoints[index] = safeX;
                                    updatedPoints[index + 1] = safeY;
                                    return { ...item, points: updatedPoints };
                                  })
                                );
                                setSaveSuccess("");
                              }}
                            />
                          );
                        })
                      )}

                  {/* Active in-progress polygon outline + dashed closing guide */}
                  {activeCanvasPoints.length >= 4 && (
                    <Line
                      points={activeCanvasPoints}
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      lineCap="round"
                      lineJoin="round"
                    />
                  )}

                  {activeCanvasPoints.length >= 6 && (
                    <Line
                      points={[
                        activeCanvasPoints[activeCanvasPoints.length - 2],
                        activeCanvasPoints[activeCanvasPoints.length - 1],
                        activeCanvasPoints[0],
                        activeCanvasPoints[1],
                      ]}
                      stroke="#f59e0b"
                      strokeWidth={1.5}
                      dash={[5, 5]}
                      opacity={0.85}
                    />
                  )}

                  {activeCanvasPoints.map((_, index) => {
                    if (index % 2 !== 0) return null;
                    const isFirst = index === 0;
                    const canSnapClose =
                      isFirst && activeCanvasPoints.length >= 6;

                    return (
                      <Circle
                        key={`active-pt-${index}`}
                        x={activeCanvasPoints[index]}
                        y={activeCanvasPoints[index + 1]}
                        radius={canSnapClose && hoverStartPoint ? 8 : isFirst ? 6 : 4.5}
                        fill={canSnapClose && hoverStartPoint ? "#0f4c5c" : "#f59e0b"}
                        stroke="#ffffff"
                        strokeWidth={2}
                        onMouseEnter={() => {
                          if (canSnapClose) setHoverStartPoint(true);
                        }}
                        onMouseLeave={() => {
                          if (canSnapClose) setHoverStartPoint(false);
                        }}
                        onClick={(event) => {
                          if (canSnapClose) {
                            event.cancelBubble = true;
                            finishPolygon();
                          }
                        }}
                      />
                    );
                  })}
                </Layer>
              </Stage>
            )}
          </div>

          <div className="region-canvas-hint">
            <span>
              {isConfirmed
                ? "Regions are locked. Click Edit Regions to adjust vertices or add outlines."
                : "Click on the photograph to place vertices. Click the starting point or press Enter to close (min 3 points). Drag handles to refine boundaries."}
            </span>
            {imageWidth > 0 && imageHeight > 0 && (
              <span className="region-dim-chip tabular-nums">
                {imageWidth} × {imageHeight} px
              </span>
            )}
          </div>

          {usedTypes.length > 0 && (
            <div className="region-legend" aria-label="Region type legend">
              {usedTypes.map((typeKey) => {
                const palette = getRegionColor(typeKey);
                const label =
                  typeKey === "unlabelled" ? "Unlabelled" : typeKey;
                return (
                  <span className="region-legend__item" key={typeKey}>
                    <span
                      className="region-legend__dot"
                      style={{ background: palette.stroke }}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Contextual Region Inspector + List */}
        <aside className="region-sidebar">
          <div className="surface-card region-inspector">
            <div className="region-panel-head">
              <h2>Region Inspector</h2>
              {selectedRegion && (
                <span className="region-id-chip tabular-nums">
                  {selectedRegion.id}
                </span>
              )}
            </div>

            {selectedRegion ? (
              <div className="region-inspector__body">
                <div className="form-field">
                  <label htmlFor="region-type">Region Type</label>
                  <select
                    id="region-type"
                    className="select-control"
                    value={selectedRegion.type || ""}
                    disabled={isConfirmed}
                    onChange={(event) => {
                      const newType = event.target.value;
                      setCompletedPolygons((previous) =>
                        previous.map((region) =>
                          region.id === selectedRegion.id
                            ? { ...region, type: newType }
                            : region
                        )
                      );
                      setRegionValidationError("");
                      setSaveSuccess("");
                    }}
                  >
                    <option value="">Select region type...</option>
                    {REGION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <dl className="region-inspector__meta">
                  <div>
                    <dt>Vertices</dt>
                    <dd className="tabular-nums">
                      {selectedRegion.points.length / 2}
                    </dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      {getMeasurement(selectedRegion.id).isConfirmed
                        ? "Measured"
                        : isConfirmed
                          ? "Needs dims"
                          : "Editable"}
                    </dd>
                  </div>
                </dl>

                {!isConfirmed && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm region-delete-btn"
                    onClick={deleteSelectedRegion}
                  >
                    <IconTrash size={14} />
                    <span>Delete {selectedRegion.id}</span>
                  </button>
                )}
              </div>
            ) : (
              <p className="region-inspector__empty">
                Select a polygon on the canvas or from the list below to assign
                a region type or adjust vertices.
              </p>
            )}
          </div>

          <div className="surface-card region-list-card">
            <div className="region-panel-head">
              <h2>Identified Regions</h2>
              <span className="region-count-badge tabular-nums">
                {completedPolygons.length}
              </span>
            </div>

            {regionsLoading ? (
              <div className="region-list-empty">
                <div className="spinner" aria-hidden="true" />
                <span>Loading saved regions...</span>
              </div>
            ) : completedPolygons.length === 0 ? (
              <div className="region-list-empty">
                <IconPolygon size={20} />
                <span>
                  No regions outlined yet. Click on the photograph to draw your
                  first polygon.
                </span>
              </div>
            ) : (
              <ul className="region-list">
                {completedPolygons.map((region) => {
                  const isSelected = region.id === selectedRegionId;
                  const palette = getRegionColor(region.type);
                  const measurement = getMeasurement(region.id);
                  const area = calculateRegionArea(region, measurement);

                  return (
                    <li key={region.id}>
                      <button
                        type="button"
                        className={`region-list__item ${
                          isSelected ? "is-selected" : ""
                        }`}
                        onClick={() => setSelectedRegionId(region.id)}
                      >
                        <span
                          className="region-list__swatch"
                          style={{ background: palette.stroke }}
                          aria-hidden="true"
                        />
                        <span className="region-list__info">
                          <strong>
                            {region.id} — {region.type || "Unlabelled"}
                          </strong>
                          <small className="tabular-nums">
                            {area > 0
                              ? `${formatNumber(area)} sq ft`
                              : `${region.points.length / 2} vertices`}
                          </small>
                        </span>
                        {measurement.isConfirmed ? (
                          <span
                            className="region-list__check"
                            title="Measurement confirmed"
                          >
                            <IconCheckCircle size={15} />
                          </span>
                        ) : !region.type ? (
                          <StatusBadge label="Type" tone="warning" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {unlabelledCount > 0 && !isConfirmed && (
              <div className="region-sidebar-alert">
                <div className="callout callout--warning">
                  <IconAlertTriangle size={15} />
                  <span>
                    {unlabelledCount} region{unlabelledCount > 1 ? "s" : ""}{" "}
                    still need a type before confirming.
                  </span>
                </div>
              </div>
            )}
          </div>
        </aside>
      </section>

      {regionValidationError && (
        <div className="callout callout--danger" role="alert">
          <IconAlertCircle size={16} />
          <span>{regionValidationError}</span>
        </div>
      )}

      {isConfirmed && (
        <div className="callout callout--success" role="status">
          <IconCheckCircle size={16} />
          <span>
            Regions confirmed. Enter and confirm dimensions for each building
            surface below before saving and proceeding to Materials.
          </span>
        </div>
      )}

      {/* Building Surface Measurements Section */}
      {isConfirmed && (
        <section
          ref={measurementsSectionRef}
          className="measurements-section"
          aria-labelledby="measurements-heading"
        >
          <div className="measurements-head">
            <div>
              <span className="eyebrow">Surface Dimensions</span>
              <h2 id="measurements-heading">
                <IconRuler size={18} />
                <span>Building Surface Measurements</span>
              </h2>
              <p>
                Calibrate dimensions using a known reference width or enter
                manual measurements in feet. All regions must be confirmed
                before saving.
              </p>
            </div>
            <StatusBadge
              label={`${confirmedMeasurementCount} / ${completedPolygons.length} confirmed`}
              tone={
                confirmedMeasurementCount === completedPolygons.length
                  ? "success"
                  : "warning"
              }
              dot
            />
          </div>

          {/* Reference Scale Calibration Bar */}
          <div className="surface-card surface-card--padded reference-card">
            <div className="reference-card__head">
              <h3>Reference Scale Calibration (Optional)</h3>
              {scale !== null && (
                <StatusBadge
                  label={`${scale.toFixed(4)} ft / image px`}
                  tone="info"
                />
              )}
            </div>

            <div className="reference-grid">
              <div className="form-field">
                <label htmlFor="reference-region">Reference Region</label>
                <select
                  id="reference-region"
                  className="select-control"
                  value={referenceRegionId}
                  onChange={(event) => {
                    setReferenceRegionId(event.target.value);
                    setMeasurementSuccess("");
                    setMeasurementError("");
                  }}
                >
                  <option value="">Select a region...</option>
                  {completedPolygons.map((region) => (
                    <option key={region.id} value={region.id}>
                      {region.id} — {region.type || "Unlabelled"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="reference-width">
                  Known Real-World Width (ft)
                </label>
                <input
                  id="reference-width"
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="input-control tabular-nums"
                  value={referenceWidth}
                  onChange={(event) => {
                    setReferenceWidth(event.target.value);
                    setMeasurementSuccess("");
                    setMeasurementError("");
                  }}
                  placeholder="e.g. 3.0"
                />
              </div>

              <div className="reference-action">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleApplyReferenceScale}
                  disabled={!scale}
                >
                  Fill Empty Dimensions
                </button>
              </div>
            </div>

            <p className="reference-note">
              Perspective and surface depth affect photo-based scaling. Always
              review and correct estimated values before confirming.
            </p>
          </div>

          {measurementError && (
            <div className="callout callout--danger" role="alert">
              <IconAlertCircle size={16} />
              <span>{measurementError}</span>
            </div>
          )}

          {measurementSuccess && (
            <div className="callout callout--success" role="status">
              <IconCheckCircle size={16} />
              <span>{measurementSuccess}</span>
            </div>
          )}

          {/* Region Measurement Cards */}
          <div className="measurement-cards-grid">
            {completedPolygons.map((region) => {
              const measurement = getMeasurement(region.id);
              const area = calculateRegionArea(region, measurement);
              const palette = getRegionColor(region.type);
              const isSelected = selectedRegionId === region.id;

              return (
                <article
                  key={region.id}
                  className={`surface-card measurement-card ${
                    isSelected ? "is-selected" : ""
                  }`}
                  onClick={() => setSelectedRegionId(region.id)}
                >
                  <div
                    className="measurement-card__head"
                    style={{ borderLeftColor: palette.stroke }}
                  >
                    <div>
                      <h3>
                        {region.id} — {region.type}
                      </h3>
                      <span className="measurement-card__confidence">
                        {measurement.confidence}
                      </span>
                    </div>
                    <StatusBadge
                      label={measurement.isConfirmed ? "Confirmed" : "Pending"}
                      tone={measurement.isConfirmed ? "success" : "warning"}
                      dot
                    />
                  </div>

                  <div className="measurement-card__body">
                    <div className="measurement-inputs">
                      <div className="form-field">
                        <label htmlFor={`${region.id}-width`}>Width (ft)</label>
                        <input
                          id={`${region.id}-width`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          className="input-control tabular-nums"
                          value={measurement.width}
                          onChange={(event) =>
                            updateMeasurement(
                              region.id,
                              "width",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      <div className="form-field">
                        <label htmlFor={`${region.id}-height`}>
                          Height (ft)
                        </label>
                        <input
                          id={`${region.id}-height`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          className="input-control tabular-nums"
                          value={measurement.height}
                          onChange={(event) =>
                            updateMeasurement(
                              region.id,
                              "height",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      {region.type === "Pillar" && (
                        <div className="form-field">
                          <label htmlFor={`${region.id}-depth`}>
                            Pillar Depth (ft)
                          </label>
                          <input
                            id={`${region.id}-depth`}
                            type="number"
                            min="0.01"
                            step="0.01"
                            className="input-control tabular-nums"
                            value={measurement.depth}
                            onChange={(event) =>
                              updateMeasurement(
                                region.id,
                                "depth",
                                event.target.value
                              )
                            }
                          />
                        </div>
                      )}

                      {(region.type === "Balcony" ||
                        region.type === "Gate Area") && (
                        <div className="form-field">
                          <label htmlFor={`${region.id}-railing`}>
                            Railing Length (ft)
                          </label>
                          <input
                            id={`${region.id}-railing`}
                            type="number"
                            min="0"
                            step="0.01"
                            className="input-control tabular-nums"
                            value={measurement.railingLength}
                            onChange={(event) =>
                              updateMeasurement(
                                region.id,
                                "railingLength",
                                event.target.value
                              )
                            }
                          />
                        </div>
                      )}
                    </div>

                    <div className="measurement-area-strip">
                      <span>Estimated Surface Area</span>
                      <strong className="tabular-nums">
                        {formatNumber(area)} sq ft
                      </strong>
                    </div>

                    <div className="form-field">
                      <label htmlFor={`${region.id}-method`}>
                        Measurement Method
                      </label>
                      <select
                        id={`${region.id}-method`}
                        className="select-control"
                        value={measurement.measurementMethod}
                        onChange={(event) =>
                          updateMeasurement(
                            region.id,
                            "measurementMethod",
                            event.target.value
                          )
                        }
                      >
                        {MEASUREMENT_METHOD_OPTIONS.map((method) => (
                          <option key={method} value={method}>
                            {method}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-field">
                      <label htmlFor={`${region.id}-assumption`}>
                        Assumption / Measurement Notes
                      </label>
                      <textarea
                        id={`${region.id}-assumption`}
                        rows={2}
                        className="textarea-control"
                        value={measurement.assumption}
                        onChange={(event) =>
                          updateMeasurement(
                            region.id,
                            "assumption",
                            event.target.value
                          )
                        }
                        placeholder="Describe the reference or assumption used."
                      />
                    </div>

                    {(region.type === "Balcony" ||
                      region.type === "Pillar") && (
                      <label className="measurement-checkbox">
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
                        <span>Include this region in total cladding area</span>
                      </label>
                    )}

                    <div className="measurement-card__footer">
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          measurement.isConfirmed
                            ? "btn-secondary"
                            : "btn-dark"
                        }`}
                        onClick={() => confirmMeasurement(region.id)}
                      >
                        <IconCheck size={14} />
                        <span>
                          {measurement.isConfirmed
                            ? "Re-confirm Measurement"
                            : "Confirm Measurement"}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Measurement Summary */}
          <div className="measurement-summary-block">
            <h3>Surface Area Summary</h3>

            {openingAreaExceedsGross && (
              <div className="callout callout--danger" role="alert">
                <IconAlertTriangle size={16} />
                <span>
                  Total window and door area exceeds gross wall area. Net
                  paintable wall area will be zero until corrected.
                </span>
              </div>
            )}

            <div className="measurement-summary-grid">
              <MetricCard
                label="Gross Wall Area"
                value={formatNumber(summary.grossWallArea)}
                unit="sq ft"
              />
              <MetricCard
                label="Openings Deduction"
                value={formatNumber(summary.openingArea)}
                unit="sq ft"
              />
              <MetricCard
                label="Net Wall Area"
                value={formatNumber(summary.netWallArea)}
                unit="sq ft"
                tone="accent"
              />
              <MetricCard
                label="Balcony Area"
                value={formatNumber(summary.balconyArea)}
                unit="sq ft"
              />
              <MetricCard
                label="Pillar Surface Area"
                value={formatNumber(summary.pillarArea)}
                unit="sq ft"
              />
              <MetricCard
                label="Railing Length"
                value={formatNumber(summary.railingLength)}
                unit="ft"
              />
              <MetricCard
                label="Total Cladding Area"
                value={formatNumber(summary.claddingArea)}
                unit="sq ft"
              />
            </div>

            <p className="measurement-disclaimer">
              Net wall area subtracts marked window and door regions from gross
              wall area. Pillar surface area uses the four-side perimeter
              multiplied by height. These are approximate planning estimates,
              not certified construction measurements.
            </p>
          </div>
        </section>
      )}

      {saveError && (
        <div className="callout callout--danger" role="alert">
          <IconAlertCircle size={16} />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="callout callout--success" role="status">
          <IconCheckCircle size={16} />
          <span>{saveSuccess}</span>
        </div>
      )}

      <footer className="region-footer">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onBack}
        >
          <IconArrowLeft size={15} />
          <span>Back to Upload</span>
        </button>

        <div className="region-footer__actions">
          {isConfirmed && (
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => saveRegionsToBackend({ advanceAfterSave: false })}
              disabled={isSaving || !hasUnsavedChanges}
            >
              <span>{isSaving ? "Saving..." : "Save Changes"}</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={() => saveRegionsToBackend({ advanceAfterSave: true })}
            disabled={!isConfirmed || isSaving}
          >
            <span>
              {isSaving
                ? "Saving Measurements..."
                : "Save & Continue to Materials"}
            </span>
            <IconArrowRight size={16} />
          </button>
        </div>
      </footer>
    </main>
  );
}

export default RegionIdentification;
