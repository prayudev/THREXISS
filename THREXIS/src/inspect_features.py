
import glob
import pyarrow.parquet as pq

files = glob.glob("data/processed/checkpoints/*.parquet")

for file in files:
    print(f"\nFile: {file}")

    parquet_file = pq.ParquetFile(file)

    for field in parquet_file.schema_arrow:
        print(f"{field.name}: {field.type}")

