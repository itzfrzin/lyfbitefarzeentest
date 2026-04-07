import fetch from 'node-fetch';

async function test() {
  const payload = {
    mealCount: 2,
    profile: {
      age: "30",
      gender: "Male",
      weight: "80",
      goal: "Lose weight",
      calories: "2000",
      macros: "Balanced"
    },
    health: {
      diet: "Vegan",
      issues: [],
      allergies: "None"
    }
  };

  console.log("Testing API with mealCount: 2...");
  const resp = await fetch('http://localhost:5173/api/generate-meal-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await resp.json();
  console.log("Response meals count:", data.meals ? data.meals.length : 'N/A');
  if (data.meals) {
    data.meals.forEach((m, i) => console.log(`Meal ${i+1}: ${m.mealName}`));
  }
}

test().catch(console.error);
