
import os
import glob
import pandas as pd

files = glob.glob("data/processed/*.parquet")

total_rows = 0

for file in files:
    df = pd.read_parquet(file)

    total_rows += len(df)

    print("\nFile:", os.path.basename(file))
    print("Shape:", df.shape)
    print("Missing values:", df.isna().sum().sum())
    print("Target counts:")
    print(df["Attack"].value_counts().to_dict())

print("\nTotal cleaned files:", len(files))
print("Total rows:", total_rows)
