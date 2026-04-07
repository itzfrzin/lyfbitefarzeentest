import { GoogleGenAI, Type } from "@google/genai";
import "dotenv/config";

async function main() {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const prompt = `Act as an expert nutritionist. Create 4 distinct personalized meals based on the following user requirements:
- Profile: Age 30, Male, Weight 80kg, Goal: Build Muscle, Target Daily Calories: 2800, Macro Preference: High-Protein
Return ONLY a perfectly structured JSON object using exactly this format (no markdown tags).
Distribute the daily calorie target across exactly 4 meals.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            meals: {
              type: Type.ARRAY,
              description: "An array containing EXACTLY 4 distinct meal objects. You must output 4 items.",
              items: {
                type: Type.OBJECT,
                properties: {
                  mealName: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  prepTime: { type: Type.INTEGER },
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
                required: ["mealName", "instructions", "prepTime", "macros"]
              }
            }
          },
          required: ["meals"]
        }
      }
    });
    console.log("SUCCESS:", response.text);
  } catch (e) {
    console.log("ERROR ==>");
    console.error(e);
  }
}
main();
