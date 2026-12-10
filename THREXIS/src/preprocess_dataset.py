
import os
import numpy as np
import pandas as pd

RAW_DIR = "data/raw/Extracted/MachineLearningCVE"
OUTPUT_DIR = "data/processed/checkpoints"

os.makedirs(OUTPUT_DIR, exist_ok=True)

for filename in os.listdir(RAW_DIR):

    if not filename.endswith(".csv"):
        continue

    input_path = os.path.join(RAW_DIR, filename)
    output_name = filename.replace(".csv", ".parquet")
    output_path = os.path.join(OUTPUT_DIR, output_name)

    if os.path.exists(output_path):
        print(f"Already processed: {filename}")
        continue

    print(f"\nProcessing: {filename}")

    df = pd.read_csv(input_path, low_memory=False)

    # Clean column names
    df.columns = df.columns.str.strip()

    # Clean attack labels
    df["Label"] = df["Label"].astype(str).str.strip()

    # Convert infinite values to missing values
    df.replace([np.inf, -np.inf], np.nan, inplace=True)

    # Binary target: 0 = BENIGN, 1 = MALICIOUS
    df["Attack"] = (df["Label"] != "BENIGN").astype("int8")

    # Save processed checkpoint
    df.to_parquet(output_path, index=False)

    print("Rows:", len(df))
    print("BENIGN:", (df["Attack"] == 0).sum())
    print("MALICIOUS:", (df["Attack"] == 1).sum())
    print("Saved:", output_path)

print("\nAll dataset files processed!")
