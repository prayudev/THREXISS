
import pandas as pd
import xgboost as xgb
import os
import gc

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

print("Loading datasets...")

X_train = pd.read_parquet("data/processed/splits/X_train.parquet")
X_test = pd.read_parquet("data/processed/splits/X_test.parquet")

y_train = pd.read_parquet("data/processed/splits/y_train.parquet")["Attack"]
y_test = pd.read_parquet("data/processed/splits/y_test.parquet")["Attack"]

# Reduce feature memory usage
X_train = X_train.astype("float32")
X_test = X_test.astype("float32")

print("\nTraining shape:", X_train.shape)
print("Testing shape:", X_test.shape)

# Calculate class imbalance ratio
scale_pos_weight = (y_train == 0).sum() / (y_train == 1).sum()

print("\nScale pos weight:", scale_pos_weight)

# XGBoost GPU model
model = xgb.XGBClassifier(
    n_estimators=100,
    max_depth=6,
    learning_rate=0.1,
    subsample=0.8,
    colsample_bytree=0.8,
    objective="binary:logistic",
    eval_metric="logloss",
    tree_method="hist",
    device="cuda",
    scale_pos_weight=scale_pos_weight,
    random_state=42,
    n_jobs=4
)

print("\nStarting XGBoost GPU training...")

model.fit(
    X_train,
    y_train,
    verbose=True
)

print("\nTraining completed!")

# Predictions
y_pred = model.predict(X_test)

print("\nModel Evaluation")
print("Accuracy:", accuracy_score(y_test, y_pred))
print("Precision:", precision_score(y_test, y_pred))
print("Recall:", recall_score(y_test, y_pred))
print("F1 Score:", f1_score(y_test, y_pred))

print("\nConfusion Matrix:")
print(confusion_matrix(y_test, y_pred))

print("\nClassification Report:")
print(classification_report(y_test, y_pred))

# Save model
os.makedirs("models", exist_ok=True)
model.save_model("models/threxis_xgboost.json")

print("\nModel saved successfully!")
