import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI(process.env.GEMINI_API_KEY || "");
console.log("ai methods:", Object.keys(ai));
console.log("ai prototype methods:", Object.keys(Object.getPrototypeOf(ai)));
