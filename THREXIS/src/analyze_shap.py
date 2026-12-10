
import pandas as pd
import xgboost as xgb
import shap
import matplotlib.pyplot as plt
import os

print("Loading trained model and test data...")

# Load model
model = xgb.XGBClassifier()
model.load_model("models/threxis_xgboost.json")

# Load test dataset
X_test = pd.read_parquet(
    "data/processed/splits/X_test.parquet"
)

# Use a sample to keep SHAP memory-efficient
X_sample = X_test.sample(
    n=1000,
    random_state=42
).astype("float32")

print("SHAP sample shape:", X_sample.shape)

# Create SHAP explainer
print("\nCreating SHAP explainer...")

explainer = shap.TreeExplainer(model)

# Calculate SHAP values
print("Calculating SHAP values...")

shap_values = explainer.shap_values(X_sample)

# Create output directory
os.makedirs("outputs/shap", exist_ok=True)

# SHAP summary plot
shap.summary_plot(
    shap_values,
    X_sample,
    max_display=15,
    show=False
)

plt.tight_layout()
plt.savefig(
    "outputs/shap/shap_summary.png",
    dpi=300,
    bbox_inches="tight"
)
plt.close()

# SHAP feature importance bar plot
shap.summary_plot(
    shap_values,
    X_sample,
    plot_type="bar",
    max_display=15,
    show=False
)

plt.tight_layout()
plt.savefig(
    "outputs/shap/shap_feature_importance.png",
    dpi=300,
    bbox_inches="tight"
)
plt.close()

print("\nSHAP analysis completed!")
print("Graphs saved in outputs/shap/")
