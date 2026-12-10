
import pandas as pd
import xgboost as xgb

from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

print("Loading trained model and test data...")

model = xgb.XGBClassifier()
model.load_model("models/threxis_xgboost.json")

X_test = pd.read_parquet("data/processed/splits/X_test.parquet")
y_test = pd.read_parquet("data/processed/splits/y_test.parquet")["Attack"]

X_test = X_test.astype("float32")

print("\nTesting complete dataset...")

y_pred = model.predict(X_test)

print("\n========== THREXIS FINAL EVALUATION ==========")

print("Accuracy:", accuracy_score(y_test, y_pred))
print("Precision:", precision_score(y_test, y_pred))
print("Recall:", recall_score(y_test, y_pred))
print("F1 Score:", f1_score(y_test, y_pred))

print("\n========== CONFUSION MATRIX ==========")
print(confusion_matrix(y_test, y_pred))

print("\n========== CLASSIFICATION REPORT ==========")
print(classification_report(
    y_test,
    y_pred,
    target_names=["BENIGN", "MALICIOUS"]
))

print("\nFull test dataset evaluation completed!")
