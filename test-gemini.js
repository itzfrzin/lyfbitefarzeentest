import "dotenv/config";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";

async function test() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Act as an expert nutritionist. Create 4 distinct personalized meals. Return a JSON object with a 'meals' array.`;
  
  try {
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
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    console.log("RESPONSE TEXT:");
    console.log(response.text);
    fs.writeFileSync("debug-out.json", response.text);
    
    const parsed = JSON.parse(response.text);
    console.log("\nPARSED KEYS:", Object.keys(parsed));
  } catch(e) {
    console.error("ERROR:", e);
  }
}

test();
