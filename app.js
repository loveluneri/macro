// 1. CONFIGURATION
const SUPABASE_URL = 'https://pvpcreiuxnqabfnblopv.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB2cGNyZWl1eG5xYWJmbmJsb3B2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ2MjU1NjEsImV4cCI6MjA5MDIwMTU2MX0.31Ter1WTtZUYEYQVhE8na6zrHZO3scn02_4G28NiRJ4';
const OPENROUTER_KEY = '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';

// --- THE FIX: Access createClient from the global 'supabase' object ---
const { createClient } = window.supabase; 
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY);

// 2. FETCH & DISPLAY LOGS
async function fetchTodayLogs() {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
        .from('daily_macros')
        .select('*')
        .eq('date', today)
        .order('created_at', { ascending: true });
    
    if (error) {
        console.error("Supabase Error:", error);
        return;
    }
    renderMeals(data);
}

function renderMeals(meals) {
    const list = document.getElementById('meal-list');
    let p=0, c=0, f=0, cal=0;
    
    list.innerHTML = meals.map(m => {
        p += m.protein; c += m.carbs; f += m.fat; cal += m.calories;
        return `
            <div class="bg-white p-4 rounded-2xl shadow-sm flex justify-between items-center border border-gray-50 animate-fade-in">
                <div>
                    <h3 class="font-bold text-gray-800">${m.meal_name}</h3>
                    <p class="text-xs text-gray-400 font-medium uppercase tracking-wider">
                        P: ${m.protein}g | C: ${m.carbs}g | F: ${m.fat}g
                    </p>
                </div>
                <div class="text-right">
                    <span class="font-black text-gray-700">${m.calories}</span>
                    <span class="text-[10px] text-gray-400 uppercase">kcal</span>
                </div>
            </div>
        `;
    }).join('');

    // Update Dashboard Numbers
    document.getElementById('sum-p').innerText = Math.round(p) + 'g';
    document.getElementById('sum-c').innerText = Math.round(c) + 'g';
    document.getElementById('sum-f').innerText = Math.round(f) + 'g';
    document.getElementById('sum-cal').innerText = Math.round(cal);
}

// 3. AI ESTIMATION (Using Llama 3.3 via OpenRouter)
async function estimateMeal() {
    const input = document.getElementById('ai-input');
    const btn = document.getElementById('ai-btn');
    const text = input.value.trim();
    
    if (!text) return;

    // Loading State
    btn.innerText = '⌛';
    btn.disabled = true;
    
    try {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${OPENROUTER_KEY}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "http://localhost:3000", // Required for OpenRouter
                "X-Title": "My HK Macro App"
            },
            body: JSON.stringify({
                model: "meta-llama/llama-3.3-70b-instruct:free",
                messages: [
                    { 
                        role: "system", 
                        content: "You are a nutrition expert. User provides a meal. Respond ONLY with a JSON object. No other text. Schema: {'protein': number, 'carbs': number, 'fat': number, 'calories': number, 'meal_name': 'short name'}" 
                    },
                    { role: "user", content: text }
                ]
            })
        });

        const data = await response.json();
        
        if (data.error) throw new Error(data.error.message);

        // Extract and clean JSON from the AI response
        const content = data.choices[0].message.content;
        const cleanJson = content.replace(/```json|```/g, '').trim();
        const mealData = JSON.parse(cleanJson);

        // Add today's date automatically
        const payload = {
            ...mealData,
            date: new Date().toISOString().split('T')[0]
        };

        // 4. SAVE TO SUPABASE
        const { error: dbError } = await supabase
            .from('daily_macros')
            .insert([payload]);

        if (dbError) throw dbError;

        // Reset and Refresh
        input.value = '';
        fetchTodayLogs();

    } catch (err) {
        console.error("Estimation failed:", err);
        alert("Oops! " + err.message);
    } finally {
        btn.innerText = '🪄';
        btn.disabled = false;
    }
}

// 5. INITIALIZE (The Fix for Enter Key)
document.addEventListener('DOMContentLoaded', () => {
    // Connect the Magic Wand button
    const btn = document.getElementById('ai-btn');
    if (btn) btn.onclick = estimateMeal;

    // Connect the Enter Key
    const input = document.getElementById('ai-input');
    if (input) {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault(); // Prevents page refresh
                estimateMeal();
            }
        });
    }

    fetchTodayLogs();
});