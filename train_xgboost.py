import os
import pandas as pd
import joblib

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report
from xgboost import XGBClassifier


def load_and_preprocess_data(file_path: str):
    """Loads and preprocesses the legal dataset."""
    print(f"Loading dataset from {file_path}...")
    df = pd.read_csv(file_path)
    df = df.dropna(subset=['clean_text', 'domain_label'])
    
    texts = df['clean_text'].astype(str).tolist()
    labels = df['domain_label'].astype(str).tolist()
    print(f"Dataset loaded with {len(texts)} samples.")
    
    return texts, labels


def train_model(data_path: str = "cleaned_legal_dataset (1).csv"):
    """Full pipeline to train the XGBoost model and save artifacts."""
    # 1. Load Data
    texts, labels = load_and_preprocess_data(data_path)

    # 2. Encode Labels
    label_encoder = LabelEncoder()
    encoded_labels = label_encoder.fit_transform(labels)

    # 3. TF-IDF Vectorization
    print("Vectorizing text data...")
    vectorizer = TfidfVectorizer(max_features=5000, ngram_range=(1, 2))
    X = vectorizer.fit_transform(texts)

    # 4. Train/Test Split
    print("Splitting data into training and testing sets...")
    X_train, X_test, y_train, y_test = train_test_split(
        X, encoded_labels, test_size=0.2, random_state=42
    )

    # 5. Train Model
    print("Training the XGBoost model...")
    classifier = XGBClassifier(
        n_estimators=100,
        max_depth=5,
        learning_rate=0.1,
        objective="multi:softprob",
        eval_metric="mlogloss"
    )
    classifier.fit(X_train, y_train)

    # 6. Evaluate Model
    print("Evaluating the model on test data...")
    y_pred = classifier.predict(X_test)
    accuracy = accuracy_score(y_test, y_pred)
    print(f"\nModel Accuracy: {accuracy:.4f}")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=label_encoder.classes_))

    # 7. Save Artifacts
    print("\nSaving model, vectorizer, and label encoder...")
    os.makedirs('backend/models', exist_ok=True)
    joblib.dump(classifier, 'backend/models/xgboost_model.joblib')
    joblib.dump(vectorizer, 'backend/models/tfidf_vectorizer.joblib')
    joblib.dump(label_encoder, 'backend/models/label_encoder.joblib')
    print("Artifacts saved successfully in backend/models/ !")


def load_artifacts():
    """Helper to load the saved model artifacts."""
    classifier = joblib.load('backend/models/xgboost_model.joblib')
    vectorizer = joblib.load('backend/models/tfidf_vectorizer.joblib')
    label_encoder = joblib.load('backend/models/label_encoder.joblib')
    return classifier, vectorizer, label_encoder


def classify_query(query: str, classifier, vectorizer, label_encoder):
    """Classifies a single legal query."""
    query_vector = vectorizer.transform([query])
    probabilities = classifier.predict_proba(query_vector)[0]
    predicted_index = probabilities.argmax()
    
    category = label_encoder.inverse_transform([predicted_index])[0]
    confidence = float(probabilities[predicted_index])
    
    return {
        "category": category,
        "confidence": round(confidence, 4)
    }


def analyze_document(text: str, classifier, vectorizer, label_encoder):
    """Analyzes a document text and assigns a risk level."""
    classification = classify_query(text, classifier, vectorizer, label_encoder)
    
    return {
        "document_type": classification["category"],
        "confidence": classification["confidence"],
        "risk_level": "HIGH" if classification["confidence"] > 0.80 else "MEDIUM"
    }


if __name__ == "__main__":
    # Execute the training pipeline by default when running the script
    train_model()