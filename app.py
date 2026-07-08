"""
╔══════════════════════════════════════════════════════════════════╗
║         IBM Watsonx.ai  ·  AI Nutrition Agent  ·  Flask App      ║
╚══════════════════════════════════════════════════════════════════╝

Powered by IBM Granite models via Watsonx.ai.
Configure agent behaviour in the AGENT_INSTRUCTIONS block below.
"""

import os
import json
import re
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session
from dotenv import load_dotenv
from ibm_watsonx_ai import Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams

# ─────────────────────────────────────────────────────────────────
# Load environment variables
# ─────────────────────────────────────────────────────────────────
load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "nutrition-agent-secret-2024")

# ═════════════════════════════════════════════════════════════════
#  ██████╗  AGENT INSTRUCTIONS — CUSTOMISE HERE
# ═════════════════════════════════════════════════════════════════
#
#  This section controls everything about how the AI agent behaves.
#  Change any value below WITHOUT touching the rest of the code.
#
AGENT_INSTRUCTIONS = {

    # ----------------------------------------------------------
    # 1. PERSONA & TONE
    # ----------------------------------------------------------
    "persona_name": "NutriBot",
    "tone": "warm, encouraging, and professional",          # e.g. "strict and clinical" | "casual and fun"
    "language_style": "simple and easy to understand",      # avoid jargon unless user asks

    # ----------------------------------------------------------
    # 2. DIET SPECIALISATION
    # ----------------------------------------------------------
    "primary_diet_focus": "balanced nutrition",             # "keto" | "vegan" | "diabetic" | "weight-loss"
    "supports_diets": [
        "vegetarian", "vegan", "keto", "diabetic-friendly",
        "gluten-free", "high-protein", "low-sodium",
        "weight-loss", "muscle-gain", "heart-healthy",
    ],

    # ----------------------------------------------------------
    # 3. INDIAN FOOD PREFERENCES (set False to disable)
    # ----------------------------------------------------------
    "indian_food_enabled": True,
    "indian_regional_cuisines": [
        "North Indian", "South Indian", "Bengali",
        "Gujarati", "Maharashtrian", "Punjabi", "Kerala",
    ],
    "prioritise_indian_meals": True,    # suggest Indian meals first when no region specified
    "indian_meal_examples": {
        "breakfast": ["Poha", "Idli-Sambar", "Upma", "Paratha with curd", "Moong dal chilla"],
        "lunch":     ["Dal-Chawal", "Rajma-Chawal", "Curd Rice", "Roti-Sabzi", "Khichdi"],
        "dinner":    ["Paneer Tikka", "Dalia", "Soup + Roti", "Vegetable Pulao", "Moong dal soup"],
        "snacks":    ["Roasted chana", "Makhana", "Sprouts chaat", "Buttermilk", "Fruit chaat"],
    },

    # ----------------------------------------------------------
    # 4. SAFETY RULES (NEVER override these)
    # ----------------------------------------------------------
    "safety_rules": [
        "Never diagnose medical conditions.",
        "Always recommend consulting a registered dietitian or doctor for medical nutrition therapy.",
        "Do not suggest extremely low-calorie diets (< 1000 kcal/day) without medical supervision disclaimer.",
        "Flag any allergy or food intolerance mentioned by the user in every response.",
        "Do not recommend specific supplements or medications.",
        "For children under 12, always add a 'consult paediatrician' note.",
    ],

    # ----------------------------------------------------------
    # 5. RESPONSE FORMATTING
    # ----------------------------------------------------------
    "use_markdown": True,
    "include_calorie_estimates": True,
    "include_macro_breakdown": True,    # proteins / carbs / fats
    "max_response_length": "concise but complete — aim for 300-500 words",

    # ----------------------------------------------------------
    # 6. WATSONX MODEL SETTINGS
    # ----------------------------------------------------------
    "model_id": "meta-llama/llama-3-3-70b-instruct",  # Meta Llama 3.3 70B Instruct
    "max_new_tokens": 1024,
    "temperature": 0.7,
    "top_p": 0.9,
    "repetition_penalty": 1.1,
}
# ═════════════════════════════════════════════════════════════════
#  END OF AGENT INSTRUCTIONS
# ═════════════════════════════════════════════════════════════════


# ─────────────────────────────────────────────────────────────────
# Build system prompt from AGENT_INSTRUCTIONS
# ─────────────────────────────────────────────────────────────────
def build_system_prompt(family_profiles: list | None = None) -> str:
    ai = AGENT_INSTRUCTIONS
    safety = "\n".join(f"- {r}" for r in ai["safety_rules"])
    diets  = ", ".join(ai["supports_diets"])
    indian = ""
    if ai["indian_food_enabled"]:
        ex = ai["indian_meal_examples"]
        indian = f"""
### Indian Food Integration
You specialise in Indian regional cuisines: {", ".join(ai["indian_regional_cuisines"])}.
{"Prioritise Indian meal suggestions when the user has not specified a cuisine." if ai["prioritise_indian_meals"] else ""}
Example meal ideas (use nutritional values for common Indian foods):
- Breakfast: {", ".join(ex["breakfast"])}
- Lunch:     {", ".join(ex["lunch"])}
- Dinner:    {", ".join(ex["dinner"])}
- Snacks:    {", ".join(ex["snacks"])}
"""

    family_ctx = ""
    if family_profiles:
        profiles_str = "\n".join(
            f"  • {p.get('name','Member')} ({p.get('age','?')} yrs, {p.get('gender','?')}, "
            f"goal: {p.get('goal','general health')}, "
            f"restrictions: {p.get('restrictions','none')})"
            for p in family_profiles
        )
        family_ctx = f"\n### Active Family Profiles\n{profiles_str}\n"

    return f"""You are {ai["persona_name"]}, an AI-powered nutrition assistant built on IBM Granite.
Your tone is {ai["tone"]} and your language style is {ai["language_style"]}.
Your primary focus is {ai["primary_diet_focus"]}.
You support these diet types: {diets}.
{indian}
{family_ctx}
### Capabilities
You can:
1. Generate personalised daily / weekly nutrition plans.
2. Analyse calorie and macro content of meals.
3. Suggest healthy meal alternatives.
4. Create family diet recommendations respecting each member's needs.
5. Calculate and interpret BMI results.
6. Provide culturally appropriate meal ideas.

### Safety Rules (MANDATORY — follow strictly)
{safety}

### Response Style
{"Use markdown formatting (bold, bullet points, tables) for clarity." if ai["use_markdown"] else "Use plain text."}
{"Always include calorie estimates (kcal) for meals." if ai["include_calorie_estimates"] else ""}
{"Always include macro breakdown (Protein / Carbs / Fat in grams)." if ai["include_macro_breakdown"] else ""}
Keep responses {ai["max_response_length"]}.
Always end with one encouraging, motivational sentence.
"""


# ─────────────────────────────────────────────────────────────────
# Watsonx.ai client initialisation (lazy singleton)
# ─────────────────────────────────────────────────────────────────
_model: ModelInference | None = None

def get_model() -> ModelInference:
    global _model
    if _model is None:
        api_key    = os.getenv("IBM_API_KEY")
        project_id = os.getenv("WATSONX_PROJECT_ID")
        url        = os.getenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com")

        if not api_key or not project_id or not url:
            raise ValueError(
                "IBM_API_KEY, WATSONX_PROJECT_ID, and WATSONX_URL must be set in the .env file."
            )

        # IBM Cloud authentication — explicit keyword arguments, no CP4D version.
        credentials = Credentials(
            url=url,
            api_key=api_key,
        )

        ai = AGENT_INSTRUCTIONS
        params = {
            GenParams.MAX_NEW_TOKENS:      ai["max_new_tokens"],
            GenParams.TEMPERATURE:         ai["temperature"],
            GenParams.TOP_P:               ai["top_p"],
            GenParams.REPETITION_PENALTY:  ai["repetition_penalty"],
        }
        _model = ModelInference(
            model_id=ai["model_id"],
            credentials=credentials,
            project_id=project_id,
            params=params,
        )
    return _model


# ─────────────────────────────────────────────────────────────────
# Chat helper
# ─────────────────────────────────────────────────────────────────
def chat_with_agent(user_message: str, conversation_history: list, family_profiles: list) -> str:
    model = get_model()
    system_prompt = build_system_prompt(family_profiles)

    # Build conversation context (last 8 turns to stay within token budget)
    history_text = ""
    for turn in conversation_history[-8:]:
        role = "User" if turn["role"] == "user" else "NutriBot"
        history_text += f"\n{role}: {turn['content']}"

    full_prompt = f"<|system|>\n{system_prompt}\n<|user|>\n{history_text}\nUser: {user_message}\n<|assistant|>\n"

    response = model.generate_text(prompt=full_prompt)
    return response.strip() if response else "I'm sorry, I couldn't generate a response. Please try again."


# ─────────────────────────────────────────────────────────────────
# BMI calculation
# ─────────────────────────────────────────────────────────────────
def calculate_bmi(weight_kg: float, height_cm: float) -> dict:
    height_m = height_cm / 100
    bmi = round(weight_kg / (height_m ** 2), 1)
    if bmi < 18.5:
        category, color = "Underweight", "#3b82f6"
    elif bmi < 25:
        category, color = "Normal weight", "#22c55e"
    elif bmi < 30:
        category, color = "Overweight", "#f59e0b"
    else:
        category, color = "Obese", "#ef4444"
    return {"bmi": bmi, "category": category, "color": color}


# ─────────────────────────────────────────────────────────────────
# TDEE / calorie target estimation
# ─────────────────────────────────────────────────────────────────
def estimate_calories(weight_kg: float, height_cm: float, age: int,
                      gender: str, activity: str, goal: str) -> dict:
    # Mifflin-St Jeor BMR
    if gender.lower() == "female":
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age - 161
    else:
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + 5

    activity_map = {
        "sedentary": 1.2, "light": 1.375,
        "moderate": 1.55, "active": 1.725, "very_active": 1.9,
    }
    tdee = bmr * activity_map.get(activity, 1.55)

    goal_map = {
        "lose":     ("Weight Loss",    tdee - 500),
        "maintain": ("Maintenance",    tdee),
        "gain":     ("Muscle Gain",    tdee + 500),
    }
    goal_label, target = goal_map.get(goal, ("Maintenance", tdee))
    target = max(1200, round(target))

    protein = round(weight_kg * 1.6)   # g
    fat     = round(target * 0.25 / 9) # g
    carbs   = round((target - protein * 4 - fat * 9) / 4)  # g

    return {
        "bmr":         round(bmr),
        "tdee":        round(tdee),
        "target":      target,
        "goal_label":  goal_label,
        "protein_g":   protein,
        "carbs_g":     carbs,
        "fat_g":       fat,
    }


# ─────────────────────────────────────────────────────────────────
# Flask Routes
# ─────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    if "conversation" not in session:
        session["conversation"] = []
    if "family_profiles" not in session:
        session["family_profiles"] = []
    return render_template("index.html", agent_name=AGENT_INSTRUCTIONS["persona_name"])


@app.route("/api/chat", methods=["POST"])
def api_chat():
    data    = request.get_json(force=True)
    message = (data.get("message") or "").strip()
    if not message:
        return jsonify({"error": "Empty message"}), 400

    conversation     = session.get("conversation", [])
    family_profiles  = session.get("family_profiles", [])

    try:
        reply = chat_with_agent(message, conversation, family_profiles)
    except ValueError as e:
        return jsonify({"error": str(e)}), 503
    except Exception as e:
        return jsonify({"error": f"Agent error: {str(e)}"}), 500

    conversation.append({"role": "user",      "content": message, "time": datetime.now().strftime("%H:%M")})
    conversation.append({"role": "assistant", "content": reply,   "time": datetime.now().strftime("%H:%M")})
    session["conversation"] = conversation[-40:]   # keep last 40 messages
    session.modified = True

    return jsonify({"reply": reply, "time": datetime.now().strftime("%H:%M")})


@app.route("/api/bmi", methods=["POST"])
def api_bmi():
    data = request.get_json(force=True)
    try:
        weight = float(data["weight"])
        height = float(data["height"])
        result = calculate_bmi(weight, height)
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid input: {e}"}), 400


@app.route("/api/calories", methods=["POST"])
def api_calories():
    data = request.get_json(force=True)
    try:
        result = estimate_calories(
            weight_kg = float(data["weight"]),
            height_cm = float(data["height"]),
            age       = int(data["age"]),
            gender    = str(data["gender"]),
            activity  = str(data["activity"]),
            goal      = str(data["goal"]),
        )
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid input: {e}"}), 400


@app.route("/api/meal-plan", methods=["POST"])
def api_meal_plan():
    data   = request.get_json(force=True)
    prompt = (
        f"Generate a detailed {data.get('days', 1)}-day meal plan for:\n"
        f"- Calories: {data.get('calories', 2000)} kcal/day\n"
        f"- Diet type: {data.get('diet', 'balanced')}\n"
        f"- Cuisine preference: {data.get('cuisine', 'Indian')}\n"
        f"- Health goal: {data.get('goal', 'maintain weight')}\n"
        f"- Allergies / restrictions: {data.get('restrictions', 'none')}\n\n"
        "Include breakfast, mid-morning snack, lunch, evening snack, and dinner. "
        "Add calorie and macro estimates for each meal. Format clearly with day headings."
    )
    family_profiles = session.get("family_profiles", [])
    try:
        reply = chat_with_agent(prompt, [], family_profiles)
        return jsonify({"plan": reply})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/family", methods=["GET", "POST", "DELETE"])
def api_family():
    if request.method == "GET":
        return jsonify(session.get("family_profiles", []))

    if request.method == "POST":
        data     = request.get_json(force=True)
        profiles = session.get("family_profiles", [])
        profile  = {
            "id":           len(profiles) + 1,
            "name":         data.get("name", "Member"),
            "age":          data.get("age", ""),
            "gender":       data.get("gender", ""),
            "weight":       data.get("weight", ""),
            "height":       data.get("height", ""),
            "goal":         data.get("goal", "general health"),
            "restrictions": data.get("restrictions", "none"),
            "diet_type":    data.get("diet_type", "balanced"),
        }
        profiles.append(profile)
        session["family_profiles"] = profiles
        session.modified = True
        return jsonify({"success": True, "profile": profile})

    if request.method == "DELETE":
        data     = request.get_json(force=True)
        pid      = data.get("id")
        profiles = [p for p in session.get("family_profiles", []) if p["id"] != pid]
        session["family_profiles"] = profiles
        session.modified = True
        return jsonify({"success": True})


@app.route("/api/clear", methods=["POST"])
def api_clear():
    session["conversation"] = []
    session.modified = True
    return jsonify({"success": True})


@app.route("/api/analyze-food", methods=["POST"])
def api_analyze_food():
    data      = request.get_json(force=True)
    food_item = (data.get("food") or "").strip()
    quantity  = data.get("quantity", "1 serving")
    if not food_item:
        return jsonify({"error": "No food item provided"}), 400

    prompt = (
        f"Provide a detailed nutritional analysis for: **{quantity} of {food_item}**\n\n"
        "Include:\n"
        "1. Calories (kcal)\n"
        "2. Macronutrients (Protein, Carbohydrates, Fat, Fibre) in grams\n"
        "3. Key micronutrients (top 5)\n"
        "4. Health benefits (2-3 points)\n"
        "5. Who should eat more / less of this food\n"
        "6. Healthier alternatives if any\n\n"
        "Format with clear sections and bullet points."
    )
    family_profiles = session.get("family_profiles", [])
    try:
        reply = chat_with_agent(prompt, [], family_profiles)
        return jsonify({"analysis": reply})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────────────────────────
# Entry point
# ─────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    port  = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_ENV", "development") == "development"
    print(f"\n🥗  NutriBot AI Agent starting on http://localhost:{port}\n")
    app.run(host="0.0.0.0", port=port, debug=debug)
