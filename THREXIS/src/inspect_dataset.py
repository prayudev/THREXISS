
import os
import pandas as pd
import numpy as np

folder = "data/raw/Extracted/MachineLearningCVE"

for file in os.listdir(folder):
    if file.endswith(".csv"):
        path = os.path.join(folder, file)

        df = pd.read_csv(path)
        df.columns = df.columns.str.strip()

        df.replace([np.inf, -np.inf], np.nan, inplace=True)

        print("\n" + "=" * 60)
        print("File:", file)
        print("Rows:", len(df))
        print("Columns:", len(df.columns))
        print("Missing values:", df.isnull().sum().sum())
        print("Duplicate rows:", df.duplicated().sum())
        print("\nAttack distribution:")
        print(df["Label"].value_counts())
