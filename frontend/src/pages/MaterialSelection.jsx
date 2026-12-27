
import { useEffect, useState } from "react";
import api from "../services/api";
import "./MaterialSelection.css";

const CATEGORIES = [
  "All Materials",
  "Paint",
  "Stone Cladding",
  "Tiles",
  "Texture Finish",
  "Glass Railing",
  "Metal Railing",
  "Panels",
];

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function MaterialSelection({ onBack, onContinue }) {
  const [materials, setMaterials] = useState([]);
  const [activeCategory, setActiveCategory] = useState("All Materials");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function fetchMaterials() {
      setLoading(true);
      setError("");

      try {
        const response = await api.get("/api/materials/");

        if (isMounted) {
          setMaterials(response.data.materials || []);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.response?.data?.detail ||
              "Unable to load materials. Please check your backend connection.",
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchMaterials();

    return () => {
      isMounted = false;
    };
  }, [retryCount]);

  const filteredMaterials =
    activeCategory === "All Materials"
      ? materials
      : materials.filter(
          (material) => material.category === activeCategory,
        );

  return (
    <main className="screen-container material-screen">
      <header className="screen-header material-header">
        <button className="material-back-button" onClick={onBack}>
          ← Back
        </button>

        <p className="eyebrow">STEP 03</p>

        <h1>Material Selection</h1>

        <p>
          Explore exterior renovation materials, compare their properties,
          and review illustrative material and labour rates.
        </p>
      </header>

      <section className="material-section">
        <div className="material-section-heading">
          <div>
            <h2>Material Catalogue</h2>
            <p>
              Browse materials available for different exterior renovation
              applications.
            </p>
          </div>

          {!loading && !error && (
            <span className="material-count">
              {filteredMaterials.length} materials
            </span>
          )}
        </div>

        <div className="material-category-list">
          {CATEGORIES.map((category) => (
            <button
              key={category}
              className={`material-category-button ${
                activeCategory === category ? "active" : ""
              }`}
              onClick={() => setActiveCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        <p className="material-rate-notice">
          Note: All displayed rates are illustrative sample rates in INR.
          They are not verified current market quotations.
        </p>

        {loading && (
          <div className="material-status">
            <p>Loading material catalogue...</p>
          </div>
        )}

        {!loading && error && (
          <div className="material-status material-error">
            <h3>Unable to load materials</h3>
            <p>{error}</p>

            <button
              className="material-retry-button"
              onClick={() => setRetryCount((count) => count + 1)}
            >
              Try Again
            </button>
          </div>
        )}

        {!loading && !error && filteredMaterials.length === 0 && (
          <div className="material-status">
            <p>No materials found in this category.</p>
          </div>
        )}

        {!loading && !error && filteredMaterials.length > 0 && (
          <div className="material-grid">
            {filteredMaterials.map((material) => (
              <article
                className="material-card"
                key={material.material_id}
              >
                <div
                  className={`material-texture texture-${material.texture_preview}`}
                  role="img"
                  aria-label={`${material.name} texture preview`}
                >
                  <span className="texture-label">
                    Texture Preview
                  </span>
                </div>

                <div className="material-card-content">
                  <span className="material-category-label">
                    {material.category}
                  </span>

                  <h3>{material.name}</h3>

                  <p className="material-description">
                    {material.description}
                  </p>

                  <div className="material-details">
                    <div>
                      <span>Unit</span>
                      <strong>{material.unit}</strong>
                    </div>

                    <div>
                      <span>Coverage per unit</span>
                      <strong>
                        {material.coverage_per_unit !== null
                          ? `${material.coverage_per_unit} sq ft`
                          : "Not applicable"}
                      </strong>
                    </div>

                    <div>
                      <span>Wastage</span>
                      <strong>
                        {material.wastage_percentage}%
                      </strong>
                    </div>
                  </div>

                  <div className="material-pricing">
                    <div>
                      <span>Material rate</span>
                      <strong>
                        {formatCurrency(material.material_rate)}
                      </strong>
                      <small>per {material.unit}</small>
                    </div>

                    <div>
                      <span>Labour rate</span>
                      <strong>
                        {formatCurrency(material.labour_rate)}
                      </strong>
                      <small>per {material.unit}</small>
                    </div>
                  </div>

                  <p className="material-id">
                    Material ID: {material.material_id}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="material-footer">
        <button
          className="material-continue-button"
          onClick={onContinue}
          disabled={loading || Boolean(error) || materials.length === 0}
        >
          Continue →
        </button>
      </footer>
    </main>
  );
}

export default MaterialSelection;
