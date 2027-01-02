import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import api from "./services/api";
import AppShell from "./components/AppShell";
import Toast from "./components/Toast";
import { getErrorMessage } from "./utils/formatters";

import Dashboard from "./pages/Dashboard";
import UploadImage from "./pages/UploadImage";
import MaterialSelection from "./pages/MaterialSelection";
import RenovationPreview from "./pages/RenovationPreview";
import Estimation from "./pages/Estimation";
import FinalReport from "./pages/FinalReport";

const RegionIdentification = lazy(
  () => import("./pages/RegionIdentification")
);

function WorkspaceLoader() {
  return (
    <main className="page-shell">
      <div
        className="surface-card"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "56px 24px",
          color: "var(--text-secondary)",
        }}
        role="status"
      >
        <div className="spinner spinner--lg" aria-hidden="true" />
        <p>Loading annotation workspace...</p>
      </div>
    </main>
  );
}

function App() {
  const [backendStatus, setBackendStatus] = useState("connecting");
  const [message, setMessage] = useState("Connecting to backend...");
  const [activeScreen, setActiveScreen] = useState("dashboard");
  const [uploadedProject, setUploadedProject] = useState(null);
  const [selectedDesignVersionId, setSelectedDesignVersionId] = useState("");
  const [estimationResult, setEstimationResult] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    api
      .get("/")
      .then((response) => {
        setBackendStatus("connected");
        setMessage(response.data.message);
      })
      .catch(() => {
        setBackendStatus("offline");
        setMessage("Backend connection failed");
      });
  }, []);

  const showToast = useCallback((text, tone = "info") => {
    setToast({ message: text, tone, id: Date.now() });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const goToScreen = useCallback((screen) => {
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const handleOpenProject = async (projectId) => {
    try {
      const response = await api.get(`/api/projects/${projectId}`);
      const project = response.data;

      const restoredProject = {
        project_id: project.project_id,
        project_name: project.project_name,
        image: {
          filename: project.image.filename,
          image_url: new URL(
            project.image.image_url,
            api.defaults.baseURL
          ).toString(),
          width: project.image.width,
          height: project.image.height,
        },
        redesigned_image_url: project.redesigned_image_url,
        status: project.status,
      };

      setUploadedProject(restoredProject);
      setSelectedDesignVersionId("");
      setEstimationResult(null);
      goToScreen("regions");
    } catch (error) {
      showToast(
        getErrorMessage(error, "Unable to open this project. Please try again."),
        "danger"
      );
    }
  };

  const handleMaterialContinue = (designVersionId) => {
    setSelectedDesignVersionId(designVersionId);
    goToScreen("preview");
  };

  const handleEstimationContinue = (result) => {
    setEstimationResult(result);
    goToScreen("report");
  };

  const resetProject = () => {
    setUploadedProject(null);
    setSelectedDesignVersionId("");
    setEstimationResult(null);
  };

  const reachableSteps = useMemo(() => {
    const steps = new Set(["upload"]);

    if (uploadedProject?.project_id) {
      steps.add("regions");
      steps.add("materials");
    }

    if (uploadedProject?.project_id && selectedDesignVersionId) {
      steps.add("preview");
      steps.add("estimation");
    }

    if (estimationResult) {
      steps.add("report");
    }

    return steps;
  }, [uploadedProject, selectedDesignVersionId, estimationResult]);

  const renderScreen = () => {
    switch (activeScreen) {
      case "upload":
        return (
          <UploadImage
            onBack={() => goToScreen("dashboard")}
            onContinue={() => goToScreen("regions")}
            onUploadSuccess={setUploadedProject}
            onNotify={showToast}
          />
        );

      case "regions":
        return (
          <Suspense fallback={<WorkspaceLoader />}>
            <RegionIdentification
              onBack={() => goToScreen("upload")}
              onContinue={() => goToScreen("materials")}
              uploadedProject={uploadedProject}
              onNotify={showToast}
            />
          </Suspense>
        );

      case "materials":
        return (
          <MaterialSelection
            onBack={() => goToScreen("regions")}
            onContinue={handleMaterialContinue}
            uploadedProject={uploadedProject}
            onNotify={showToast}
          />
        );

      case "preview":
        return (
          <RenovationPreview
            onBack={() => goToScreen("materials")}
            onContinue={() => goToScreen("estimation")}
            uploadedProject={uploadedProject}
            designVersionId={selectedDesignVersionId}
            onDesignVersionChange={setSelectedDesignVersionId}
            onNotify={showToast}
          />
        );

      case "estimation":
        return (
          <Estimation
            onBack={() => goToScreen("preview")}
            onContinue={handleEstimationContinue}
            uploadedProject={uploadedProject}
            designVersionId={selectedDesignVersionId}
            onNotify={showToast}
          />
        );

      case "report":
        return (
          <FinalReport
            onBack={() => goToScreen("estimation")}
            onDashboard={() => {
              resetProject();
              goToScreen("dashboard");
            }}
            uploadedProject={uploadedProject}
            estimationResult={estimationResult}
            onNotify={showToast}
          />
        );

      default:
        return (
          <Dashboard
            onCreateProject={() => {
              resetProject();
              goToScreen("upload");
            }}
            onOpenProject={handleOpenProject}
            onNotify={showToast}
            backendMessage={message}
          />
        );
    }
  };

  return (
    <AppShell
      activeScreen={activeScreen}
      uploadedProject={uploadedProject}
      backendStatus={backendStatus}
      backendMessage={message}
      reachableSteps={reachableSteps}
      onGoHome={() => {
        resetProject();
        goToScreen("dashboard");
      }}
      onSelectStep={goToScreen}
    >
      {renderScreen()}
      <Toast toast={toast} onDismiss={dismissToast} />
    </AppShell>
  );
}

export default App;
