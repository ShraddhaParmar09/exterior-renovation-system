
from sqlalchemy import inspect, text

from app.database import engine


def migrate_projects_table():
    """Safely add project metadata columns without losing existing records."""

    with engine.begin() as connection:
        inspector = inspect(connection)
        existing_columns = {
            column["name"]
            for column in inspector.get_columns("projects")
        }

        migrations = {
            "project_name": (
                "ALTER TABLE projects "
                "ADD COLUMN project_name VARCHAR(150) "
                "NOT NULL DEFAULT 'Untitled Project'"
            ),
            "redesigned_image_url": (
                "ALTER TABLE projects "
                "ADD COLUMN redesigned_image_url VARCHAR(500)"
            ),
            "status": (
                "ALTER TABLE projects "
                "ADD COLUMN status VARCHAR(50) "
                "NOT NULL DEFAULT 'Uploaded'"
            ),
            "created_at": (
                "ALTER TABLE projects "
                "ADD COLUMN created_at DATETIME"
            ),
        }

        for column_name, sql in migrations.items():
            if column_name not in existing_columns:
                connection.exec_driver_sql(sql)
                print(f"Added column: {column_name}")
            else:
                print(f"Already exists: {column_name}")

        # Give existing projects readable default names.
        connection.execute(
            text("""
                UPDATE projects
                SET project_name = 'Project ' || substr(project_id, 1, 8)
                WHERE project_name = 'Untitled Project'
            """)
        )

        # Preserve all existing records and populate their creation dates.
        connection.execute(
            text("""
                UPDATE projects
                SET created_at = CURRENT_TIMESTAMP
                WHERE created_at IS NULL
            """)
        )

        connection.execute(
            text("""
                UPDATE projects
                SET status = 'Uploaded'
                WHERE status IS NULL OR status = ''
            """)
        )

        project_count = connection.execute(
            text("SELECT COUNT(*) FROM projects")
        ).scalar_one()

        print(f"\nMigration completed. Project count: {project_count}")

        columns = inspect(connection).get_columns("projects")
        print("Current project columns:")
        for column in columns:
            print(f"- {column['name']}")


if __name__ == "__main__":
    migrate_projects_table()
