import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 5173;

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

app.use(express.json());

// NOTE: This key is kept server-side (not exposed to the browser).
// For best practice, set SPOONACULAR_API_KEY in your environment.
const SPOONACULAR_API_KEY =
  process.env.SPOONACULAR_API_KEY || "c29c92dbbbc443abb04b87eead98074b";

app.get("/api/meals", async (req, res) => {
  try {
    const number = String(req.query.number || "6");
    const type = String(req.query.type || "dinner");
    const minCalories = String(req.query.minCalories || "300");
    const maxCalories = String(req.query.maxCalories || "900");
    const diet = String(req.query.diet || "");
    const intolerances = String(req.query.intolerances || "");
    const preferQuick = String(req.query.preferQuick || "1") === "1";

    const params = new URLSearchParams({
      apiKey: SPOONACULAR_API_KEY,
      number,
      type,
      addRecipeNutrition: "true",
      minCalories,
      maxCalories,
      sort: "random",
    });

    if (diet) params.set("diet", diet);
    if (intolerances) params.set("intolerances", intolerances);
    if (preferQuick) params.set("maxReadyTime", "30");

    const url = `https://api.spoonacular.com/recipes/complexSearch?${params.toString()}`;
    const r = await fetch(url);
    if (!r.ok) {
      const t = await r.text();
      res.status(r.status).send(t || "Spoonacular error");
      return;
    }
    const data = await r.json();

    const results = Array.isArray(data?.results) ? data.results : [];

    // Convert Spoonacular recipes into “deliverable meal options”
    const items = results.map((it) => {
      const nutrients = it?.nutrition?.nutrients;
      const calories = Array.isArray(nutrients)
        ? nutrients.find((n) => String(n.name).toLowerCase() === "calories")?.amount
        : null;

      return {
        id: it.id,
        name: it.title,
        image: it.image,
        calories: typeof calories === "number" ? calories : null,
        deliveryWindow: "Next delivery window",
      };
    });

    res.json({ items });
  } catch (e) {
    res.status(500).json({ error: "Server error" });
  }
});

// Serve the static site
app.use(express.static(__dirname));

// POST endpoint for AI Meal Plan generation
app.post("/api/generate-meal-plan", async (req, res) => {
  const { profile, health, lifestyle, mealCount: rawMealCount } = req.body;
  const mealCount = Math.max(1, Math.min(10, parseInt(rawMealCount) || 4));
  try {

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Gemini API key is not configured." });
    }
    
    const prompt = `Act as an expert nutritionist. You MUST create exactly ${mealCount} distinct personalized meals based on the following user requirements:
- Profile: Age ${profile?.age}, ${profile?.gender}, Weight ${profile?.weight}kg, Goal: ${profile?.goal}, Target Daily Calories: ${profile?.calories}, Macro Preference: ${profile?.macros}
- Health & Diet: Diet: ${health?.diet}, Health Issues: ${(health?.issues || []).join(', ') || 'None'}, Allergies/Exclusions: ${health?.allergies || 'None'}

CRITICAL INSTRUCTION: You MUST return a JSON array containing EXACTLY ${mealCount} meal objects. 
If ${mealCount} is 1, return an array with 1 object. If ${mealCount} is 6, return an array with 6 objects.
DO NOT return a default count of 4. Adhere strictly to the requested count: ${mealCount}.
Distribute the daily calorie target intelligently across these ${mealCount} meals.
For each meal, estimate a realistic market price in USD (between $10 and $20).
Return ONLY a perfectly structured JSON object using exactly this format (no markdown tags).`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            meals: {
              type: Type.ARRAY,
              description: `An array containing EXACTLY ${mealCount} distinct meal objects.`,
              items: {
                type: Type.OBJECT,
                properties: {
                  mealName: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  prepTime: { type: Type.INTEGER },
                  price: { type: Type.NUMBER, description: "Realistic market price in USD, between 10 and 20" },
                  macros: {
                    type: Type.OBJECT,
                    properties: {
                      calories: { type: Type.INTEGER },
                      protein: { type: Type.INTEGER },
                      carbs: { type: Type.INTEGER },
                      fats: { type: Type.INTEGER }
                    },
                    required: ["calories", "protein", "carbs", "fats"]
                  }
                },
                required: ["mealName", "instructions", "prepTime", "price", "macros"]
              }
            }
          },
          required: ["meals"]
        }
      }
    });

    let mealPlan;
    try {
      mealPlan = JSON.parse(response.text);
    } catch (parseError) {
      console.warn("Failed to parse Gemini output, using fallback");
      mealPlan = {};
    }

    if (!mealPlan.meals || !Array.isArray(mealPlan.meals)) {
      mealPlan = { meals: generateAlgorithmicMeals(profile, health, mealCount) };
    } else if (mealPlan.meals.length !== mealCount) {
      console.warn(`Gemini returned ${mealPlan.meals.length} meals instead of ${mealCount}. Truncating or padding.`);
      if (mealPlan.meals.length > mealCount) {
        mealPlan.meals = mealPlan.meals.slice(0, mealCount);
      } else {
        const extra = generateAlgorithmicMeals(profile, health, mealCount - mealPlan.meals.length);
        mealPlan.meals = [...mealPlan.meals, ...extra];
      }
    }

    res.json(mealPlan);
  } catch (error) {
    console.error("Gemini API Error details:", {
      message: error.message,
      stack: error.stack,
      response: error.response?.data || "No response data"
    });
    // Algorithmic Mock Generation (Activates during 429 Rate Limits / Quota Exhaustion)
    res.json({ meals: generateAlgorithmicMeals(profile, health, mealCount) });
  }
});

// Shared algorithmic meal generator — used as primary fallback
function generateAlgorithmicMeals(profile, health, count = 3) {
    const isVegan = health?.diet === 'Vegan' || health?.diet === 'Vegetarian';
    const goalRaw = (profile?.goal || 'Fit').toLowerCase();
    const GOAL_ADJECTIVES = {
      'lose':   'Lean', 'weight': 'Lean', 'slim': 'Lean', 'cut': 'Lean',
      'gain':   'Hearty', 'bulk':  'Hearty', 'muscle': 'Hearty', 'build': 'Hearty',
      'fit':    'Active', 'health': 'Nourishing', 'maintain': 'Balanced',
      'energy': 'Energy', 'boost': 'Energy'
    };
    const goalKey = Object.keys(GOAL_ADJECTIVES).find(k => goalRaw.includes(k)) || 'fit';
    const goalPrefix = GOAL_ADJECTIVES[goalKey] || 'Fresh';
    const totalCals = Number(profile?.calories) || 2000;
    const baseCals = Math.floor(totalCals / count);
    
    let proP = 0.3, carbP = 0.4, fatP = 0.3;
    if (profile?.macros === 'High Protein') { proP = 0.45; carbP = 0.35; fatP = 0.20; }
    if (profile?.macros === 'Low Carb') { proP = 0.40; carbP = 0.20; fatP = 0.40; }

    const proteinsVegan = ["Tofu", "Tempeh", "Lentils", "Chickpeas", "Black Beans", "Edamame", "Seitan", "Quinoa", "Hemp Seeds", "Peas"];
    const proteinsMeat  = ["Chicken Breast", "Lean Beef", "Salmon", "Turkey", "Tuna", "Shrimp", "Egg Whites", "Cod", "Tilapia", "Pork Tenderloin"];
    const basesLowCarb  = ["Cauliflower Rice", "Zucchini Noodles", "Mixed Greens", "Roasted Broccoli", "Spaghetti Squash", "Lettuce Cups", "Cabbage Slaw", "Radish", "Cucumber Slices", "Celery"];
    const basesStandard = ["Brown Rice", "Quinoa", "Sweet Potato", "Whole Wheat Pasta", "Farro", "Oats", "Barley", "Lentil Pasta", "Buckwheat", "Wild Rice"];

    const allergyList = (health?.allergies || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);

    let filteredProteins = (isVegan ? proteinsVegan : proteinsMeat).filter(p => 
      !allergyList.some(a => p.toLowerCase().includes(a))
    );
    // Extreme fallback if user is allergic to EVERYTHING in a list
    if (filteredProteins.length === 0) filteredProteins = isVegan ? ["Tofu"] : ["Egg Whites"];

    let filteredBases = (profile?.macros === 'Low Carb' ? basesLowCarb : basesStandard).filter(b => 
      !allergyList.some(a => b.toLowerCase().includes(a))
    );
    if (filteredBases.length === 0) filteredBases = ["Mixed Greens"];

    const proteins = filteredProteins;
    const bases    = filteredBases;
    const actns = ["Oven bake", "Slow simmer", "Roast until golden", "Grill over medium heat", "Quick pan-fry", "Steam", "Poach", "Sauté", "Air fry", "Broil"];
    const styles = ["Bowl", "Wrap", "Salad", "Plate", "Skillet", "Stir-fry", "Bake", "Soup", "Tacos", "Casserole"];

    // Base price heuristic: higher protein meals cost a bit more
    const basePrices = { "Salmon": 18, "Shrimp": 17, "Lean Beef": 16, "Cod": 15, "Tilapia": 14,
        "Chicken Breast": 13, "Turkey": 13, "Tuna": 12, "Pork Tenderloin": 12, "Egg Whites": 10,
        "Tofu": 10, "Tempeh": 11, "Seitan": 12, "Edamame": 10, "Hemp Seeds": 11,
        "Lentils": 9, "Chickpeas": 9, "Black Beans": 9, "Quinoa": 10, "Peas": 9 };

    const meals = [];
    for (let i = 0; i < count; i++) {
        const pName = proteins[i % proteins.length];
        const bName = bases[i % bases.length];
        const aName = actns[i % actns.length];
        const sName = styles[i % styles.length];
        const prep = 20 + (i % 3) * 5;
        const price = parseFloat(((basePrices[pName] || 12) + (Math.random() * 2 - 1)).toFixed(2));

        let instruction = `${aName} the ${pName.toLowerCase()} with ${bName.toLowerCase()} and season to taste.`;
        if (health?.allergies && health.allergies.toLowerCase() !== 'none') {
            instruction += ` Free of ${health.allergies}.`;
        }
        if (health?.issues && health.issues.length > 0) {
            instruction += ` Prepared for ${health.issues.join(', ')}.`;
        }

        const variance = (0.85 + Math.random() * 0.3); // +/- 15%
        const cals = Math.floor(baseCals * variance);
        const proC = Math.floor((cals * proP) / 4);
        const carbC = Math.floor((cals * carbP) / 4);
        const fatC = Math.floor((cals * fatP) / 9);

        meals.push({
            mealName: `${goalPrefix} ${pName} & ${bName} ${sName}`,
            instructions: instruction,
            prepTime: prep,
            price,
            macros: { calories: cals, protein: proC, carbs: carbC, fats: fatC }
        });
    }

    meals.sort(() => Math.random() - 0.5);
    return meals;
}

app.get("/api/generate-meal-idea", async (req, res) => {
  const { type, diet, intolerances } = req.query;
  try {
    const prompt = `Generate exactly ONE quick, realistic, healthy recipe idea for ${type || 'dinner'}.
Diet restrictions: ${diet || 'none'}, Allergies/Exclusions: ${intolerances || 'none'}.
Return a JSON object conforming precisely to the schema, with a placeholder Unsplash food image URL in the image field.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            image: { type: Type.STRING, description: "A realistic food image URL from Unsplash" },
            instructions: { type: Type.STRING, description: "Brief 1-line description or recipe overview" },
            prepTime: { type: Type.INTEGER, description: "Prep time in minutes" },
            calories: { type: Type.INTEGER }
          },
          required: ["name", "instructions", "prepTime", "calories", "image"]
        }
      }
    });

    const meal = JSON.parse(response.text);
    res.json({ items: [meal] });
  } catch (error) {
    console.error("Gemini Idea API Error details:", {
      message: error.message,
      status: error.status,
      response: error.response?.data
    });

    // Fallback: Use generateAlgorithmicMeals to provide a consistent response if Gemini is unavailable
    const fallbackMeals = generateAlgorithmicMeals({ goal: 'fit' }, { diet: diet || 'Any', allergies: intolerances || 'None' }, 1);
    const fallbackMeal = {
      name: fallbackMeals[0].mealName,
      image: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=1000&auto=format&fit=crop",
      instructions: fallbackMeals[0].instructions,
      prepTime: fallbackMeals[0].prepTime,
      calories: fallbackMeals[0].macros.calories
    };
    
    res.json({ items: [fallbackMeal] });
  }
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`LyfBite running at http://localhost:${port}`);
});

