# 🏡 Exterior Renovation Studio

### AI-Based Exterior House Renovation & Cost Estimation System

<p align="center">
  <strong>Redesign. Visualize. Estimate.</strong>
  <br/>
  An interactive platform to transform exterior renovation planning into a structured digital workflow.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" />
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" />
  <img src="https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/OpenCV-Image_Processing-5C3EE8?style=for-the-badge&logo=opencv&logoColor=white" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLite-Database-003B57?style=flat-square&logo=sqlite&logoColor=white" />
  <img src="https://img.shields.io/badge/SQLAlchemy-ORM-D71F00?style=flat-square" />
  <img src="https://img.shields.io/badge/ReportLab-PDF_Reports-2E8B57?style=flat-square" />
</p>

---

## ✨ About the Project

What if you could plan an exterior house renovation, experiment with different materials, visualize the redesigned appearance, and estimate the renovation budget — all in one place?

**Exterior Renovation Studio** is a full-stack web application designed to simplify the exterior house renovation planning process.

Users can upload a house photograph, identify individual building regions, assign renovation materials, generate visual previews, calculate material quantities and costs, and save everything in a downloadable PDF report.

The application connects image processing, interactive region editing, material management, estimation logic, project persistence, and report generation into one continuous workflow.

> From an uploaded photograph to a complete renovation estimate — everything organized in one workspace.

## 🧭 Table of Contents

- [✨ About the Project](#-about-the-project)
- [📸 Application Showcase](#-application-showcase)
- [🚀 Key Features](#-key-features)
- [🖥️ Application Workflow](#️-application-workflow)
- [🏗️ System Architecture](#️-system-architecture)
- [🧰 Technology Stack](#-technology-stack)
- [📂 Project Structure](#-project-structure)
- [⚙️ Installation and Setup](#️-installation-and-setup)
- [🔌 API Documentation](#-api-documentation)
- [📄 PDF Report Generation](#-pdf-report-generation)
- [🧪 Testing and Verification](#-testing-and-verification)
- [⚠️ Assumptions and Limitations](#️-assumptions-and-limitations)
- [🔮 Future Improvements](#-future-improvements)
- [👩‍💻 Developer](#-developer)

---

## 📸 Application Showcase

Explore the application's major screens and renovation workflow.

### 🏠 Project Dashboard

<p align="center">
  <img src="documentation/screenshots/dashboard.png" width="90%" alt="Exterior Renovation Studio dashboard" />
</p>

### 📁 Saved Projects

<p align="center">
  <img src="documentation/screenshots/saved-projects.png" width="90%" alt="Saved renovation projects" />
</p>

### 📤 Image Upload

<p align="center">
  <img src="documentation/screenshots/upload-image.png" width="90%" alt="House photograph upload and validation" />
</p>

### ✏️ Building Region Identification

<p align="center">
  <img src="documentation/screenshots/region-identification.png" width="90%" alt="Interactive building region identification" />
</p>

### 📐 Measurements

<p align="center">
  <img src="documentation/screenshots/measurements.png" width="90%" alt="Building region measurements" />
</p>

### 🎨 Material Selection

<p align="center">
  <img src="documentation/screenshots/material-selection.png" width="90%" alt="Exterior material selection" />
</p>

### 🏡 Renovation Preview

<p align="center">
  <img src="documentation/screenshots/renovation-preview.png" width="90%" alt="Original and redesigned house preview" />
</p>

### 🧮 Cost Estimation

<p align="center">
  <img src="documentation/screenshots/cost-estimation.png" width="90%" alt="Renovation quantity and cost estimation" />
</p>

### 📑 Final Report

<p align="center">
  <img src="documentation/screenshots/final-report.png" width="90%" alt="Final renovation report screen" />
</p>

### 📄 Generated PDF Report

<p align="center">
  <img src="documentation/screenshots/pdf-report.png" width="90%" alt="Generated renovation PDF report" />
</p>

---

## 🚀 Key Features

### 01. 📸 Smart Project Creation & Image Upload

- Create renovation projects with custom project names.
- Upload exterior house photographs.
- Support for JPG, JPEG and PNG formats.
- File-size and image-dimension validation.
- Image-quality checks for brightness and blur.
- Persistent project records.

### 02. ✏️ Interactive Building Region Identification

- Define building regions using editable polygon selections.
- Identify areas such as:
  - Main walls
  - Balconies
  - Pillars
  - Railings
  - Other exterior surfaces
- Edit region boundaries directly on the photograph.
- Save and restore region coordinates.
- Generate individual masks for selected regions.

### 03. 📐 Measurement Management

- Enter dimensions for identified building regions.
- Support width, height, depth and railing-length measurements.
- Record measurement methods and assumptions.
- Confirm measurements before proceeding.
- Restore previously saved measurements when reopening projects.

### 04. 🎨 Material Catalogue & Design Versions

- Browse the available exterior material catalogue.
- Explore material categories such as:
  - Paint
  - Stone Cladding
  - Tiles
  - Texture Finish
  - Glass Railing
  - Metal Railing
  - Panels
- Assign materials to individual building regions.
- Maintain multiple design versions.
- Restore the correct material assignments for each saved version.

### 05. 🏠 Renovation Preview Generation

- Generate a redesigned exterior preview.
- Apply material textures within the corresponding building-region masks.
- Preserve the original photograph as the visual base.
- Display original and redesigned photographs side by side.
- Show assigned material summaries.
- Regenerate previews when material assignments change.

### 06. 🧮 Material Quantity Estimation

Calculate estimated material requirements using:

- Confirmed surface measurements.
- Material coverage rates.
- Number of coats.
- Wastage percentages.
- Material-specific quantity calculations.

The system presents calculated quantities for the selected renovation design.

### 07. 💰 Renovation Cost Estimation

Generate a structured renovation budget containing:

- Material costs.
- Labour costs.
- Category-wise cost breakdown.
- Material and labour rate assumptions.
- Total estimated renovation cost.

### 08. 💾 Persistent Project Management

Projects are not limited to a single browser session.

- Save project information.
- Reopen existing projects.
- Rename saved projects.
- Restore original photographs and region measurements.
- Restore material assignments and design versions.
- Retrieve saved estimation results.
- Maintain the relationship between a saved design and its corresponding estimate.

### 09. 📑 Downloadable Five-Page PDF Report

Generate a detailed renovation report directly from the application.

| Page | Content |
|---|---|
| 01 | Project Overview |
| 02 | Redesigned Preview and Material Summary |
| 03 | Area and Quantity Estimation |
| 04 | Cost Estimation |
| 05 | Assumptions and Limitations |

The report uses saved project and estimation information rather than independently recalculating and potentially changing the displayed estimate.

---

## 🖥️ Application Workflow

The application follows a connected, step-by-step renovation workflow.

```mermaid
flowchart TD
    A([Start]) --> B[Create Renovation Project]
    B --> C[Upload House Photograph]
    C --> D[Validate Image]
    D --> E[Identify Building Regions]
    E --> F[Edit and Confirm Regions]
    F --> G[Enter Measurements]
    G --> H[Select Exterior Materials]
    H --> I[Assign Materials to Regions]
    I --> J[Generate Renovation Preview]
    J --> K[Calculate Surface Areas]
    K --> L[Estimate Material Quantities]
    L --> M[Calculate Renovation Costs]
    M --> N[Save Project and Design]
    N --> O[Generate PDF Report]
    O --> P([Complete])
```

---

## 🏗️ System Architecture

The application follows a modular frontend-backend architecture.

```mermaid
flowchart TB
    U[User]

    subgraph Frontend["Frontend - React + Vite"]
        A[Dashboard]
        B[Image Upload]
        C[Region Editor]
        D[Material Selection]
        E[Renovation Preview]
        F[Estimation]
        G[PDF Report]
    end

    subgraph Backend["Backend - FastAPI"]
        API[REST API]
        PS[Project Service]
        RS[Region Service]
        MS[Material Service]
        PVS[Preview Service]
        ES[Estimation Service]
        RPS[Report Service]
    end

    DB[(SQLite Database)]
    FS[(Image and Report Storage)]

    U --> A
    A --> B --> C --> D --> E --> F --> G

    A --> API
    B --> API
    C --> API
    D --> API
    E --> API
    F --> API
    G --> API

    API --> PS
    API --> RS
    API --> MS
    API --> PVS
    API --> ES
    API --> RPS

    PS --> DB
    RS --> DB
    MS --> DB
    ES --> DB
    PVS --> FS
    RPS --> FS
```

### Architecture Highlights

- **React frontend:** Interactive user interface and renovation workflow.
- **FastAPI backend:** REST API and application business logic.
- **SQLAlchemy:** Database models and persistence.
- **SQLite:** Local relational database.
- **OpenCV and Pillow:** Image validation and processing.
- **Region masks:** Isolate individual building surfaces for material previews.
- **ReportLab:** Generate structured PDF reports.

---

## 🧰 Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, Vite 8, JavaScript |
| Interactive Editing | React Konva, Konva |
| API Communication | Axios |
| File Upload | React Dropzone |
| Backend | Python, FastAPI, Uvicorn |
| Database | SQLite, SQLAlchemy |
| Data Validation | Pydantic |
| Image Processing | OpenCV, Pillow, NumPy |
| PDF Generation | ReportLab |
| Version Control | Git, GitHub |

---

## 📂 Project Structure

```text
exterior-renovation-system/
│
├── backend/
│   ├── app/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── database.py
│   │   ├── main.py
│   │   └── migrations.py
│   │
│   ├── requirements.txt
│   ├── uploads/
│   ├── masks/
│   ├── generated/
│   └── reports/
│
├── frontend/
│   ├── src/
│   │   ├── assets/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.jsx
│   │   └── main.jsx
│   │
│   └── package.json
│
├── documentation/
│   └── screenshots/
│       ├── dashboard.png
│       ├── saved-projects.png
│       ├── upload-image.png
│       ├── region-identification.png
│       ├── measurements.png
│       ├── material-selection.png
│       ├── renovation-preview.png
│       ├── cost-estimation.png
│       ├── final-report.png
│       └── pdf-report.png
│
├── sample_data/
├── .gitignore
└── README.md
```

---

## ⚙️ Installation and Setup

### Prerequisites

Make sure the following are installed:

- Python 3.12
- Node.js and npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/ShraddhaParmar09/exterior-renovation-system.git

cd exterior-renovation-system
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Create a virtual environment:

```bash
python -m venv venv
```

Activate it on Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI server:

```bash
uvicorn app.main:app --reload
```

Backend:

`http://127.0.0.1:8000`

### 3. Frontend Setup

Open another terminal at the project root:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Frontend:

`http://localhost:5173`

### 4. API Documentation

FastAPI automatically provides interactive API documentation.

`http://127.0.0.1:8000/docs`

---

## 🔌 API Documentation

The backend exposes REST API endpoints for the application's core modules.

| Module | Endpoint | Method |
|---|---|---|
| Upload Project | `/api/projects/upload` | POST |
| List Projects | `/api/projects/` | GET |
| Get Project | `/api/projects/{project_id}` | GET |
| Rename Project | `/api/projects/{project_id}` | PUT |
| Get Regions | `/api/projects/{project_id}/regions` | GET |
| Save Regions | `/api/projects/{project_id}/regions` | POST |
| Materials | `/api/materials` | GET |
| Design Versions | `/api/projects/{project_id}/design-versions` | GET |
| Material Assignments | `/api/projects/{project_id}/design-versions/{design_version_id}/assignments` | GET |
| Generate Preview | `/api/projects/{project_id}/design-versions/{design_version_id}/preview` | POST |
| Generate Estimate | `/api/projects/{project_id}/design-versions/{design_version_id}/estimation` | POST |
| Retrieve Estimate | `/api/projects/{project_id}/design-versions/{design_version_id}/estimation` | GET |
| Download PDF | `/api/projects/{project_id}/report` | GET |

---

## 📄 PDF Report Generation

The report-generation module uses ReportLab to create a five-page PDF document.

It includes:

- Project metadata and original photograph.
- Correct saved design-version preview.
- Material assignments and summaries.
- Building surface measurements.
- Material quantity calculations.
- Wastage and coverage assumptions.
- Material and labour costs.
- Total estimated renovation budget.
- Important limitations and disclaimers.

Reports are generated through:

```http
GET /api/projects/{project_id}/report
```

---

## 🧪 Testing and Verification

The following application workflows have been exercised during development:

| Feature | Verification |
|---|---|
| Image upload and validation | Verified |
| Region creation and persistence | Verified |
| Measurement restoration | Verified |
| Material assignment | Verified |
| Design-version management | Verified |
| Renovation preview generation | Verified |
| Saved estimate restoration | Verified |
| Project reopening | Verified |
| PDF generation | Verified |
| PDF browser download | Verified |

These are development verification results, not a claim of complete automated test-suite coverage.

---

## ⚠️ Assumptions and Limitations

- Building regions are identified through user-defined polygon selections. Automatic segmentation is not currently implemented.
- Material previews use generated textures and region masks rather than a photorealistic generative AI model.
- Measurements may depend on manual input and reference assumptions.
- Material quantities depend on coverage, coats, dimensions and wastage settings.
- Material and labour prices are configurable/sample estimation values, not guaranteed market quotations.
- Final construction measurements and costs should be verified by qualified professionals.
- The current implementation is a prototype without a complete multi-user authentication system.

---

## 🔮 Future Improvements

Potential directions for extending the platform:

- AI-based automatic building-region segmentation.
- Generative AI-powered photorealistic renovation previews.
- More advanced material texture and lighting simulation.
- Real-world material catalogue and supplier integration.
- Improved measurement assistance using image-based scale estimation.
- User authentication and multi-user project management.
- Interactive 3D exterior visualization.
- Cloud storage and deployment.
- Short animated product walkthrough demonstrating the complete renovation workflow.

---

## 👩‍💻 Developer

**Shraddha Parmar**

AI/ML Engineer | Full-Stack AI Applications | Computer Vision

GitHub: [@ShraddhaParmar09](https://github.com/ShraddhaParmar09)

### ⭐ Support

If you find this project interesting, consider giving the repository a star!

---

<p align="center">
  <strong>Built with curiosity, creativity, and code. 💜</strong>
</p>