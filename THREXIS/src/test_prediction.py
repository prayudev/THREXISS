
import pandas as pd
import xgboost as xgb
import shap

# Load trained model
model = xgb.XGBClassifier()
model.load_model("models/threxis_xgboost.json")

# Load test data
X_test = pd.read_parquet(
    "data/processed/splits/X_test.parquet"
)

# Select one network record
y_test = pd.read_parquet("data/processed/splits/y_test.parquet")["Attack"]

malicious_index = y_test[y_test == 1].index[0]
sample = X_test.loc[[malicious_index]].astype("float32")

# Predict
prediction = model.predict(sample)[0]
probability = model.predict_proba(sample)[0]

print("\n========== THREXIS DETECTION ==========")

print(
    "Prediction:",
    "MALICIOUS" if prediction == 1 else "BENIGN"
)

print(f"Benign Probability: {probability[0]*100:.2f}%")
print(f"Malicious Probability: {probability[1]*100:.2f}%")

# Explain prediction using SHAP
explainer = shap.TreeExplainer(model)
shap_values = explainer.shap_values(sample)

importance = pd.DataFrame({
    "Feature": sample.columns,
    "SHAP Value": shap_values[0]
})

importance["Absolute Impact"] = importance["SHAP Value"].abs()

importance = importance.sort_values(
    "Absolute Impact",
    ascending=False
)

print("\n========== AI EXPLANATION ==========")
print(importance.head(10).to_string(index=False))

print("\nDetection and explanation completed!")
