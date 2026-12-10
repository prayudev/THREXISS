
import glob
import pandas as pd

files = glob.glob("data/processed/*.parquet")

df = pd.concat(
    [pd.read_parquet(f) for f in files],
    ignore_index=True
)

feature_cols = [
    c for c in df.columns
    if c not in ["Label", "Attack"]
]

# Step 1: Remove exact duplicate records
df = df.drop_duplicates()

# Step 2: Identify conflicting feature combinations
conflicts = (
    df.groupby(feature_cols, dropna=False)["Attack"]
    .nunique()
)

ambiguous = conflicts[conflicts > 1]

# Step 3: Remove ambiguous feature combinations
clean_df = df.merge(
    ambiguous.reset_index()[feature_cols],
    on=feature_cols,
    how="left",
    indicator=True
)

clean_df = clean_df[
    clean_df["_merge"] == "left_only"
].drop(columns=["_merge"])

print("Rows after deduplication:", len(df))
print("Ambiguous records removed:", len(df) - len(clean_df))
print("Final clean dataset rows:", len(clean_df))

print("\nFinal class distribution:")
print(clean_df["Attack"].value_counts())

print("\nFinal dataset shape:", clean_df.shape)

# Save final cleaned dataset
output_path = "data/processed/final_dataset.parquet"

clean_df.to_parquet(
    output_path,
    engine="pyarrow",
    compression="snappy",
    index=False
)

print("\nFinal dataset saved successfully!")
print("Location:", output_path)