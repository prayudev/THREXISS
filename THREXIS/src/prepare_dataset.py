
import os
import glob
import pandas as pd

DATA_DIR = "data/processed/checkpoints"
OUTPUT_DIR = "data/processed"

os.makedirs(OUTPUT_DIR, exist_ok=True)

constant_columns = [
    "Bwd PSH Flags",
    "Bwd URG Flags",
    "Fwd Avg Bytes/Bulk",
    "Fwd Avg Packets/Bulk",
    "Fwd Avg Bulk Rate",
    "Bwd Avg Bytes/Bulk",
    "Bwd Avg Packets/Bulk",
    "Bwd Avg Bulk Rate"
]

files = glob.glob(os.path.join(DATA_DIR, "*.parquet"))

for file in files:
    print("Preparing:", os.path.basename(file))

    df = pd.read_parquet(file)

    df.drop(columns=constant_columns, inplace=True)

    output_name = os.path.basename(file)
    output_path = os.path.join(OUTPUT_DIR, output_name)

    df.to_parquet(output_path, index=False)

    print("Saved:", output_path)
    print("Shape:", df.shape)

print("\nCleaned dataset prepared successfully!")
