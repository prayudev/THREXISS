
import glob
import pandas as pd

files = glob.glob("data/processed/*.parquet")

print("Loading cleaned datasets...")

df = pd.concat(
    [pd.read_parquet(file) for file in files],
    ignore_index=True
)

print("\nTotal rows:", len(df))

# Exact duplicate rows
duplicate_count = df.duplicated().sum()

print("Exact duplicate rows:", duplicate_count)
print("Unique rows:", len(df) - duplicate_count)

# Same network features but different attack labels
feature_cols = [
    col for col in df.columns
    if col not in ["Label", "Attack"]
]

print("\nChecking conflicting labels...")

label_counts = df.groupby(
    feature_cols,
    dropna=False
)["Attack"].nunique()

conflicts = (label_counts > 1).sum()

print("Feature combinations with conflicting labels:", conflicts)

print("\nDuplicate analysis completed!")


print("\nInvestigating conflicting labels...")

conflict_data = df.merge(
    label_counts[label_counts > 1].reset_index()[
        feature_cols
    ],
    on=feature_cols,
    how="inner"
)

print("\nConflicting records:", len(conflict_data))

print("\nAttack label distribution:")
print(conflict_data.groupby(
    feature_cols,
    dropna=False
)["Attack"].value_counts().head(20))

print("\nOriginal labels:")
print(conflict_data["Label"].value_counts())

conflict_data.to_csv(
    "data/processed/conflicting_labels.csv",
    index=False
)

print("\nConflict report saved!")


print("\nBinary conflict summary:")

binary_conflicts = (
    conflict_data.groupby(feature_cols, dropna=False)["Attack"]
    .nunique()
)

print(
    "Feature combinations with both BENIGN and MALICIOUS:",
    (binary_conflicts > 1).sum()
)

print("\nBinary label counts in conflict records:")
print(conflict_data["Attack"].value_counts())
