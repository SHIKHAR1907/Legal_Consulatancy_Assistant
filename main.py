import os
import joblib
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from dotenv import load_dotenv
from google import genai

# Load environment variables from the .env file located next to this script
_env_path = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=_env_path, override=True)
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

# Initialise the new google-genai client
_gemini_client = None
if GEMINI_API_KEY and GEMINI_API_KEY != "your_gemini_api_key_here":
    _gemini_client = genai.Client(api_key=GEMINI_API_KEY)

app = FastAPI(
    title="Legal Document Analysis API",
    description="API for classifying legal documents using XGBoost and explaining them with Gemini",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Load ML models at startup
# ---------------------------------------------------------------------------
MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")

try:
    classifier    = joblib.load(os.path.join(MODELS_DIR, "xgboost_model.joblib"))
    vectorizer    = joblib.load(os.path.join(MODELS_DIR, "tfidf_vectorizer.joblib"))
    label_encoder = joblib.load(os.path.join(MODELS_DIR, "label_encoder.joblib"))
    print("XGBoost models loaded successfully!")
except Exception as e:
    print(f"Warning: Could not load models. Did you train them first? Error: {e}")
    classifier, vectorizer, label_encoder = None, None, None

# ---------------------------------------------------------------------------
# Risk-level mapping
# ---------------------------------------------------------------------------
_HIGH_RISK_CATEGORIES = {
    "Criminal Law", "Criminal", "criminal_law",
    "Constitutional Law", "Human Rights",
    "Cyber Law", "Intellectual Property",
}
_LOW_RISK_CATEGORIES = {
    "Consumer Rights", "consumer_rights",
    "General", "general",
}

def get_risk_level(category: str, confidence: float) -> str:
    """Determine risk level based on document category and model confidence."""
    cat = category.strip()
    if cat in _HIGH_RISK_CATEGORIES:
        return "HIGH"
    if cat in _LOW_RISK_CATEGORIES and confidence >= 0.70:
        return "LOW"
    if confidence < 0.50:
        return "LOW"   # model is uncertain — likely a simple/general query
    return "MEDIUM"

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------
class DocumentRequest(BaseModel):
    text: str
    jurisdiction: str = "General / International"

class DocumentResponse(BaseModel):
    document_type: str
    confidence: float
    risk_level: str
    ai_summary: str

# ---------------------------------------------------------------------------
# Core logic
# ---------------------------------------------------------------------------
def classify_query(query: str):
    if not classifier or not vectorizer or not label_encoder:
        raise HTTPException(status_code=500, detail="XGBoost models are not loaded.")

    query_vector  = vectorizer.transform([query])
    probabilities = classifier.predict_proba(query_vector)[0]
    predicted_idx = int(probabilities.argmax())

    category   = label_encoder.inverse_transform([predicted_idx])[0]
    confidence = float(probabilities[predicted_idx])

    return {"category": category, "confidence": round(confidence, 4)}


def get_gemini_summary(text: str, category: str, jurisdiction: str) -> str:
    if _gemini_client is None:
        return "Gemini API key not configured. Please add it to backend/.env."

    prompt = f"""You are an expert Legal Consultation Assistant specializing in {jurisdiction} law.
My machine learning model classified the following query as '{category}'.

Please provide a short, easy-to-understand response, highlight any potential risks, \
and outline typical legal procedures if applicable.

User Query:
{text}"""

    models_to_try = [
        "gemini-2.5-flash-lite",
        "gemini-3.1-pro-preview",
        "gemini-2.5-pro",
        "gemini-2.5-flash",
        "gemini-2.0-flash",
        "gemini-1.5-flash",
        "gemini-1.5-pro",
    ]

    last_error = None
    for model_name in models_to_try:
        try:
            response = _gemini_client.models.generate_content(
                model=model_name,
                contents=prompt,
            )
            return response.text
        except Exception as e:
            last_error = e
            print(f"Model {model_name} failed: {e}. Trying next model...")

    return f"Error generating summary. All models failed. Last error: {last_error}"

# ---------------------------------------------------------------------------
# API routes
# ---------------------------------------------------------------------------
@app.post("/analyze", response_model=DocumentResponse, tags=["Analysis"])
async def analyze_document(request: DocumentRequest):
    """
    Analyzes a legal query/document.
    1. Uses XGBoost to classify the document type.
    2. Uses Gemini to provide a plain-English summary and risk explanation.
    """
    classification = classify_query(request.text)
    risk_level     = get_risk_level(classification["category"], classification["confidence"])
    ai_summary     = get_gemini_summary(request.text, classification["category"], request.jurisdiction)

    return DocumentResponse(
        document_type=classification["category"],
        confidence=classification["confidence"],
        risk_level=risk_level,
        ai_summary=ai_summary,
    )


@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint"""
    return {
        "status": "ok",
        "models_loaded": classifier is not None,
        "gemini_configured": _gemini_client is not None,
    }


# ---------------------------------------------------------------------------
# Serve frontend
# ---------------------------------------------------------------------------
_frontend_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")

if os.path.exists(_frontend_path):
    app.mount("/static", StaticFiles(directory=_frontend_path), name="static")


@app.get("/", tags=["UI"])
async def serve_ui():
    """Serve the frontend UI"""
    index_path = os.path.join(_frontend_path, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {"error": "Frontend UI not found"}
