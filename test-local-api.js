import fetch from 'node-fetch';

async function testApi() {
    try {
        const payload = {
            profile: {
                age: 28,
                gender: 'Male',
                weight: 80,
                goal: 'Muscle Gain',
                calories: 2500,
                macros: 'High Protein'
            },
            health: {
                diet: 'Standard',
                allergies: 'None',
                issues: []
            },
            mealCount: 2
        };

        console.log('Testing /api/generate-meal-plan...');
        const response = await fetch('http://localhost:5173/api/generate-meal-plan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            console.error('API Error:', response.status, await response.text());
            return;
        }

        const data = await response.json();
        console.log('AI Response:', JSON.stringify(data, null, 2));
    } catch (error) {
        console.error('Fetch Error:', error);
    }
}

testApi();
