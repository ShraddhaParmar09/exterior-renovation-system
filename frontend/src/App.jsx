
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

  switch (activeScreen) {
    case "upload":
      return (
        <UploadImage
          onBack={() => goToScreen("dashboard")}
          onContinue={() => goToScreen("regions")}
        />
      );

    case "regions":
      return (
        <RegionIdentification
          onBack={() => goToScreen("upload")}
          onContinue={() => goToScreen("materials")}
        />
      );

    case "materials":
      return (
        <MaterialSelection
          onBack={() => goToScreen("regions")}
          onContinue={() => goToScreen("preview")}
        />
      );

    case "preview":
      return (
        <RenovationPreview
          onBack={() => goToScreen("materials")}
          onContinue={() => goToScreen("estimation")}
        />
      );

    case "estimation":
      return (
        <Estimation
          onBack={() => goToScreen("preview")}
          onContinue={() => goToScreen("report")}
        />
      );

    case "report":
      return (
        <FinalReport
          onBack={() => goToScreen("estimation")}
          onDashboard={() => goToScreen("dashboard")}
        />
      );

    default:
      return (
        <Dashboard
          onCreateProject={() => goToScreen("upload")}
          backendMessage={message}
        />
      );
  }
}

export default App;
