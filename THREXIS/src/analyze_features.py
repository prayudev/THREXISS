
import os
import glob
import pandas as pd

DATA_DIR = "data/processed/checkpoints"
files = glob.glob(os.path.join(DATA_DIR, "*.parquet"))

total_missing = {}
total_rows = 0
unique_values = {}

for file in files:
    print("Analyzing:", os.path.basename(file))

    df = pd.read_parquet(file)
    total_rows += len(df)

    for col in df.columns:
        total_missing[col] = total_missing.get(col, 0) + df[col].isna().sum()

        if col not in unique_values:
            unique_values[col] = set()

        unique_values[col].update(df[col].dropna().unique())

constant_columns = [
    col for col, values in unique_values.items()
    if len(values) <= 1 and col not in ["Label", "Attack"]
]

print("\nTotal rows:", total_rows)
print("\nConstant columns:", constant_columns)

print("\nColumns with missing values:")
for col, count in total_missing.items():
    if count > 0:
        print(col, ":", count)

print("\nFeature analysis completed!")
