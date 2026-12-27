import { useEffect, useState } from "react";
import api from "./services/api";

import Dashboard from "./pages/Dashboard";
import UploadImage from "./pages/UploadImage";
import RegionIdentification from "./pages/RegionIdentification";
import MaterialSelection from "./pages/MaterialSelection";
import RenovationPreview from "./pages/RenovationPreview";
import Estimation from "./pages/Estimation";
import FinalReport from "./pages/FinalReport";

function App() {
  const [message, setMessage] = useState("Connecting to backend...");
  const [activeScreen, setActiveScreen] = useState("dashboard");
  const [uploadedProject, setUploadedProject] = useState(null);
  const [selectedDesignVersionId, setSelectedDesignVersionId] = useState("");
  const [estimationResult, setEstimationResult] = useState(null);

  useEffect(() => {
    api.get("/")
      .then((response) => {
        setMessage(response.data.message);
      })
      .catch(() => {
        setMessage("Backend connection failed");
      });
  }, []);

  const goToScreen = (screen) => {
    setActiveScreen(screen);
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

  switch (activeScreen) {
    case "upload":
      return (
        <UploadImage
          onBack={() => goToScreen("dashboard")}
          onContinue={() => goToScreen("regions")}
          onUploadSuccess={setUploadedProject}
        />
      );

    case "regions":
      return (
        <RegionIdentification
          onBack={() => goToScreen("upload")}
          onContinue={() => goToScreen("materials")}
          uploadedProject={uploadedProject}
        />
      );

    case "materials":
      return (
        <MaterialSelection
          onBack={() => goToScreen("regions")}
          onContinue={handleMaterialContinue}
          uploadedProject={uploadedProject}
        />
      );

    case "preview":
      return (
        <RenovationPreview
          onBack={() => goToScreen("materials")}
          onContinue={() => goToScreen("estimation")}
          uploadedProject={uploadedProject}
          designVersionId={selectedDesignVersionId}
        />
      );

    case "estimation":
      return (
        <Estimation
          onBack={() => goToScreen("preview")}
          onContinue={handleEstimationContinue}
          uploadedProject={uploadedProject}
          designVersionId={selectedDesignVersionId}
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
        />
      );

    default:
      return (
        <Dashboard
          onCreateProject={() => {
            resetProject();
            goToScreen("upload");
          }}
          backendMessage={message}
        />
      );
  }
}

export default App;