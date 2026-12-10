
import numpy as np
import pandas as pd
import xgboost as xgb

from src.cicids_features import extract_features


# Load trained THREXIS model
model = xgb.XGBClassifier()
model.load_model("models/threxis_xgboost.json")

expected_features = list(model.feature_names_in_)


# Synthetic flow for schema testing ONLY
flow = {
    "source": ("192.168.1.10", 50000),
    "destination": ("192.168.1.20", 443),
    "protocol": 6,

    "forward": [
        {
            "timestamp": 1000.0,
            "length": 60,
            "header_length": 40,
            "payload_length": 20,
            "tcp_flags": 2,
            "window": 64240,
        },
        {
            "timestamp": 1000.1,
            "length": 150,
            "header_length": 40,
            "payload_length": 110,
            "tcp_flags": 24,
            "window": 64240,
        },
    ],

    "backward": [
        {
            "timestamp": 1000.2,
            "length": 100,
            "header_length": 40,
            "payload_length": 60,
            "tcp_flags": 16,
            "window": 65535,
        },
    ],
}


features = extract_features(flow)

actual_features = list(features.keys())

missing = sorted(set(expected_features) - set(actual_features))
extra = sorted(set(actual_features) - set(expected_features))

print("Expected features:", len(expected_features))
print("Extracted features:", len(actual_features))
print("Missing features:", missing)
print("Extra features:", extra)

if missing or extra:
    raise ValueError("Feature schema does not match trained model")

feature_df = pd.DataFrame(
    [features],
    columns=expected_features
).astype("float32")

if not np.isfinite(feature_df.to_numpy()).all():
    raise ValueError("Non-finite feature values detected")

print("\nFeature schema validation PASSED")
print("Data shape:", feature_df.shape)
print("Data type:", feature_df.dtypes.unique())
print("\nNOTE: Synthetic data; no threat prediction performed.")
