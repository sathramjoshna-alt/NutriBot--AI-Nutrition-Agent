# 🥗 NutriBot — AI-Powered Nutrition Agent

> Built with **IBM Watsonx.ai (Granite 3.3)** · **Python Flask** · **Bootstrap 5**

An intelligent, full-stack nutrition assistant with a modern chat UI, meal planner, BMI calculator, food analyzer, and family diet profile management — all powered by IBM's Granite large language model.

---

## ✨ Features

| Feature | Description |
|---|---|
| 💬 **AI Chat** | Conversational nutrition guidance via IBM Granite |
| 📊 **Dashboard** | Personalised calorie & macro targets with donut chart |
| 🗓️ **Meal Planner** | 1–7 day AI-generated meal plans (Indian & global) |
| ⚖️ **BMI Calculator** | Visual BMI gauge with category classification |
| 🔥 **Calorie Calculator** | TDEE + macro split using Mifflin-St Jeor formula |
| 🍛 **Food Analyzer** | Instant nutritional breakdown for any food item |
| 👨‍👩‍👧 **Family Profiles** | Per-member diet goals, restrictions, and AI plans |
| 🌙 **Dark Mode** | One-click theme toggle with local persistence |
| 📱 **Mobile Responsive** | Full Bootstrap 5 responsive layout |

---

## 🚀 Quick Start

### 1. Prerequisites
- Python 3.10 or higher
- An [IBM Cloud account](https://cloud.ibm.com/registration)
- A [Watsonx.ai project](https://dataplatform.cloud.ibm.com/)

### 2. Clone / Download
```bash
cd your-project-directory
```

### 3. Create a virtual environment
```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate
```

### 4. Install dependencies
```bash
pip install -r requirements.txt
```

### 5. Configure environment variables
```bash
cp .env.example .env
```

Edit `.env` and fill in your credentials:
```
IBM_API_KEY=your_ibm_cloud_api_key_here
WATSONX_PROJECT_ID=your_watsonx_project_id_here
WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=some_random_secret_string_here
FLASK_ENV=development
PORT=5000
```

#### How to get IBM credentials:
1. Log in to [IBM Cloud](https://cloud.ibm.com)
2. Go to **Manage → Access (IAM) → API Keys** → Create an API key
3. Open [Watsonx.ai](https://dataplatform.cloud.ibm.com/) → Create a project → Copy the **Project ID** from project settings

### 6. Run the application
```bash
python app.py
```

Open your browser at **http://localhost:5000**

---

## 🧠 Customising the AI Agent

All agent behaviour is controlled by the `AGENT_INSTRUCTIONS` dictionary at the top of [`app.py`](app.py). No deep code changes needed — just edit the values:

```python
AGENT_INSTRUCTIONS = {

    # Change the assistant name
    "persona_name": "NutriBot",

    # Tone: "strict and clinical" | "warm and encouraging" | "casual and fun"
    "tone": "warm, encouraging, and professional",

    # Primary diet focus
    "primary_diet_focus": "balanced nutrition",

    # Enable Indian food suggestions
    "indian_food_enabled": True,
    "prioritise_indian_meals": True,

    # Safety rules (always enforced)
    "safety_rules": [
        "Never diagnose medical conditions.",
        "Always recommend consulting a dietitian for medical nutrition therapy.",
        ...
    ],

    # IBM Granite model settings
    "model_id": "ibm/granite-3-3-8b-instruct",
    "temperature": 0.7,       # 0.0 = precise, 1.0 = creative
    "max_new_tokens": 1024,
}
```

### Available Granite Models
| Model ID | Description |
|---|---|
| `ibm/granite-3-3-8b-instruct` | Granite 3.3 8B — recommended (balanced) |
| `ibm/granite-3-3-2b-instruct` | Granite 3.3 2B — faster, lighter |
| `ibm/granite-13b-instruct-v2` | Granite 13B — more detailed responses |

---

## 📁 Project Structure

```
nutrition-agent/
├── app.py                  # Flask backend + AGENT_INSTRUCTIONS
├── requirements.txt        # Python dependencies
├── .env.example            # Environment variable template
├── .env                    # Your credentials (git-ignored)
├── templates/
│   └── index.html          # Main HTML template (Bootstrap 5)
├── static/
│   ├── css/
│   │   └── style.css       # Custom CSS + dark mode
│   └── js/
│       └── app.js          # Frontend JavaScript
└── README.md               # This file
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Main app page |
| `POST` | `/api/chat` | Send a message to the AI agent |
| `POST` | `/api/bmi` | Calculate BMI |
| `POST` | `/api/calories` | Calculate TDEE and macros |
| `POST` | `/api/meal-plan` | Generate AI meal plan |
| `POST` | `/api/analyze-food` | Analyze food nutrition |
| `GET/POST/DELETE` | `/api/family` | Manage family profiles |
| `POST` | `/api/clear` | Clear chat history |

---

## 🚢 Deployment

### Option A — IBM Cloud Code Engine (Recommended)
```bash
# Install IBM Cloud CLI
# https://cloud.ibm.com/docs/cli

ibmcloud login
ibmcloud ce project create --name nutribot
ibmcloud ce app create \
  --name nutribot \
  --image <your-docker-image> \
  --env IBM_API_KEY=<key> \
  --env WATSONX_PROJECT_ID=<id> \
  --env FLASK_SECRET_KEY=<secret>
```

### Option B — Docker
```dockerfile
# Dockerfile (create this file)
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "app:app"]
```

```bash
docker build -t nutribot .
docker run -p 5000:5000 --env-file .env nutribot
```

### Option C — Gunicorn (Production)
```bash
gunicorn --bind 0.0.0.0:5000 --workers 4 --timeout 120 app:app
```

### Option D — Heroku / Railway / Render
- Set environment variables in the platform dashboard
- Add a `Procfile`:
  ```
  web: gunicorn app:app
  ```

---

## 🔒 Security Notes

- **Never commit `.env`** — it's already in `.gitignore`
- Use **HTTPS** in production
- Rotate the `FLASK_SECRET_KEY` before deploying
- Consider **rate limiting** for the `/api/chat` endpoint in production

---

## 🛠️ Troubleshooting

| Issue | Solution |
|---|---|
| `IBM_API_KEY not set` | Check your `.env` file is in the project root |
| `401 Unauthorized` | API key is invalid or expired — regenerate in IBM Cloud IAM |
| `404 model not found` | Verify the model ID in `AGENT_INSTRUCTIONS["model_id"]` |
| `Connection error` | Check `WATSONX_URL` — use the correct region endpoint |
| Slow responses | Reduce `max_new_tokens` in `AGENT_INSTRUCTIONS` |

---

## 📄 License

MIT License — free to use, modify, and distribute.

---

*Made with ❤️ using IBM Watsonx.ai + Granite · Python Flask · Bootstrap 5*
