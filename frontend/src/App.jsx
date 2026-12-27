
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
      window.alert(
        error.response?.data?.detail ||
        "Unable to open this project. Please try again."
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
          onOpenProject={handleOpenProject}
          backendMessage={message}
        />
      );
  }
}

export default App;
