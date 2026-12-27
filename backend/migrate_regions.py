
import sqlite3

connection = sqlite3.connect("renovation.db")

try:
    connection.execute("PRAGMA foreign_keys = OFF")

    connection.execute("BEGIN")

    connection.execute("""
        CREATE TABLE regions_new (
            region_id VARCHAR(50) NOT NULL,
            project_id VARCHAR(36) NOT NULL,
            region_type VARCHAR(100) NOT NULL,
            polygon_coordinates JSON NOT NULL,
            estimated_dimensions JSON,
            is_confirmed BOOLEAN NOT NULL DEFAULT 0,
            PRIMARY KEY (region_id, project_id),
            FOREIGN KEY (project_id) REFERENCES projects(project_id)
        )
    """)

    connection.execute("""
        INSERT INTO regions_new (
            region_id,
            project_id,
            region_type,
            polygon_coordinates,
            estimated_dimensions,
            is_confirmed
        )
        SELECT
            region_id,
            project_id,
            region_type,
            polygon_coordinates,
            estimated_dimensions,
            is_confirmed
        FROM regions
    """)

    connection.execute("DROP TABLE regions")

    connection.execute(
        "ALTER TABLE regions_new RENAME TO regions"
    )

    connection.commit()

    print("Regions table migrated successfully.")

except Exception:
    connection.rollback()
    raise

finally:
    connection.close()
