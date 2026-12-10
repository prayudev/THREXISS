
import xgboost as xgb
import pandas as pd
import matplotlib.pyplot as plt
import os

# Load trained model
model = xgb.XGBClassifier()
model.load_model("models/threxis_xgboost.json")

# Extract feature importance
importance = pd.DataFrame({
    "Feature": model.feature_names_in_,
    "Importance": model.feature_importances_
})

importance = importance.sort_values(
    by="Importance",
    ascending=False
)

print("\nTop 15 Important Features:")
print(importance.head(15).to_string(index=False))

# Save feature importance
os.makedirs("outputs", exist_ok=True)

importance.to_csv(
    "outputs/feature_importance.csv",
    index=False
)

# Plot top 15 features
top_features = importance.head(15).sort_values(
    by="Importance"
)

plt.figure(figsize=(10, 7))
plt.barh(
    top_features["Feature"],
    top_features["Importance"]
)

plt.xlabel("Importance Score")
plt.ylabel("Network Features")
plt.title("THREXIS - Top 15 Feature Importance")
plt.tight_layout()

plt.savefig(
    "outputs/feature_importance.png",
    dpi=300
)

plt.show()

print("\nFeature importance saved successfully!")

