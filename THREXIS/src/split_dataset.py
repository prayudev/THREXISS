
import pandas as pd
from sklearn.model_selection import GroupShuffleSplit

# Load dataset
df = pd.read_parquet("data/processed/final_dataset.parquet")

# Separate features and target
X = df.drop(columns=["Label", "Attack"])
y = df["Attack"]

# Create a group ID for identical feature vectors
groups = pd.util.hash_pandas_object(X, index=False)

# Split without allowing identical feature groups in both sets
splitter = GroupShuffleSplit(
    n_splits=1,
    test_size=0.20,
    random_state=42
)

train_idx, test_idx = next(
    splitter.split(X, y, groups=groups)
)

# Create train and test sets
X_train = X.iloc[train_idx]
X_test = X.iloc[test_idx]

y_train = y.iloc[train_idx]
y_test = y.iloc[test_idx]

print("Training samples:", len(X_train))
print("Testing samples:", len(X_test))

print("\nTraining distribution:")
print(y_train.value_counts())

print("\nTesting distribution:")
print(y_test.value_counts())

import os

os.makedirs("data/processed/splits", exist_ok=True)

X_train.to_parquet("data/processed/splits/X_train.parquet")
X_test.to_parquet("data/processed/splits/X_test.parquet")

y_train.to_frame().to_parquet("data/processed/splits/y_train.parquet")
y_test.to_frame().to_parquet("data/processed/splits/y_test.parquet")

print("\nTrain-test datasets saved successfully!")