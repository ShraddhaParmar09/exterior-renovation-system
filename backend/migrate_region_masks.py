import json
import math
import re
import sqlite3
from pathlib import Path

from PIL import Image, ImageDraw


BACKEND_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BACKEND_DIR / "renovation.db"
UPLOAD_DIR = BACKEND_DIR / "uploads"
MASK_DIR = BACKEND_DIR / "masks"


def generate_mask(
    coordinates,
    width,
    height,
    output_path,
):
    if len(coordinates) < 6 or len(coordinates) % 2 != 0:
        raise ValueError("Invalid polygon coordinates.")

    points = []

    for index in range(0, len(coordinates), 2):
        x = float(coordinates[index])
        y = float(coordinates[index + 1])

        if not math.isfinite(x) or not math.isfinite(y):
            raise ValueError("Invalid polygon coordinate.")

        if not (0 <= x <= width and 0 <= y <= height):
            raise ValueError("Polygon is outside the image.")

        points.append((x, y))

    mask = Image.new("L", (width, height), 0)

    ImageDraw.Draw(mask).polygon(
        points,
        fill=255,
    )

    output_path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    mask.save(output_path, format="PNG")


def migrate():
    if not DATABASE_PATH.exists():
        raise FileNotFoundError(
            f"Database not found: {DATABASE_PATH}"
        )

    connection = sqlite3.connect(DATABASE_PATH)

    try:
        cursor = connection.cursor()

        columns = [
            column[1]
            for column in cursor.execute(
                "PRAGMA table_info(regions)"
            ).fetchall()
        ]

        if "mask_path" not in columns:
            cursor.execute(
                "ALTER TABLE regions ADD COLUMN mask_path VARCHAR(500)"
            )
            connection.commit()

            print("Added mask_path column to regions table.")

        else:
            print("mask_path column already exists.")

        records = cursor.execute(
            """
            SELECT
                regions.region_id,
                regions.project_id,
                regions.polygon_coordinates,
                projects.image_filename
            FROM regions
            JOIN projects
                ON regions.project_id = projects.project_id
            """
        ).fetchall()

        generated_count = 0
        skipped_count = 0

        for region_id, project_id, coordinates_json, image_filename in records:
            if not re.fullmatch(r"[A-Za-z0-9_-]+", region_id):
                print(f"Skipped unsafe region ID: {region_id}")
                skipped_count += 1
                continue

            image_path = UPLOAD_DIR / image_filename

            if not image_path.is_file():
                print(f"Original image not found for {region_id}.")
                skipped_count += 1
                continue

            try:
                coordinates = json.loads(coordinates_json)

                with Image.open(image_path) as image:
                    width, height = image.size

                mask_filename = f"{region_id}.png"
                mask_path = MASK_DIR / project_id / mask_filename

                generate_mask(
                    coordinates=coordinates,
                    width=width,
                    height=height,
                    output_path=mask_path,
                )

                mask_url = (
                    f"/masks/{project_id}/{mask_filename}"
                )

                cursor.execute(
                    """
                    UPDATE regions
                    SET mask_path = ?
                    WHERE region_id = ?
                      AND project_id = ?
                    """,
                    (mask_url, region_id, project_id),
                )

                generated_count += 1

            except (
                ValueError,
                TypeError,
                json.JSONDecodeError,
                OSError,
            ) as error:
                print(
                    f"Could not generate mask for {region_id}: {error}"
                )
                skipped_count += 1

        connection.commit()

        print("Region mask migration completed.")
        print(f"Masks generated: {generated_count}")
        print(f"Regions skipped: {skipped_count}")

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


if __name__ == "__main__":
    migrate()