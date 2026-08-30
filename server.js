require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- YOUTUBE API ---
app.get('/api/youtube', async (req, res) => {
    try {
        const query = req.query.q;
        const apiKey = process.env.YOUTUBE_API_KEY;
        // Removed videoEmbeddable=true to widen search results
        const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=9&q=${encodeURIComponent(query)}&type=video&key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();
        console.log(`YouTube Search [${query}]: Found ${data.items?.length || 0} videos`);
        res.json(data);
    } catch (error) {
        console.error('YouTube API Error:', error);
        res.status(500).json({ error: 'Failed to fetch YouTube videos' });
    }
});

// Per-key cooldown tracker
const _keyCooldowns = new Map();

// --- DIAGNOSTIC: List available Gemini models ---
app.get('/api/list-models', async (req, res) => {
    const key = process.env.GEMINI_API_KEY_1;
    if (!key) return res.json({ error: 'No key configured' });
    try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
        const data = await r.json();
        const models = (data.models || []).map(m => ({
            name: m.name,
            supports: (m.supportedGenerationMethods || [])
        }));
        res.json({ total: models.length, models });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// --- GROQ API HELPER ---
async function callGroq(prompt, isJson, systemText, tokenLimit) {
    const groqKeys = [
        process.env.GROQ_API_KEY_1,
        process.env.GROQ_API_KEY_2,
        process.env.GROQ_API_KEY_3,
        process.env.GROQ_API_KEY_4,
        process.env.GROQ_API_KEY_5
    ].filter(k => !!k && k !== 'your_groq_api_key_here');

    if (groqKeys.length === 0) return null;

    const now = Date.now();
    const availableKeys = groqKeys.filter(k => now >= (_keyCooldowns.get(k) || 0));

    if (availableKeys.length === 0) return null;

    const targetModel = 'qwen/qwen3.6-27b';

    for (let i = 0; i < availableKeys.length; i++) {
        const apiKey = availableKeys[i];
        try {
            console.log(`Attempting generation with Groq API (${targetModel})...`);
            const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: targetModel,
                    messages: [
                        { role: 'system', content: systemText },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.1,
                    max_tokens: Math.min(tokenLimit, 4000),
                    ...(isJson ? { response_format: { type: 'json_object' } } : {})
                })
            });

            const data = await response.json();

            if (response.status === 429 || data.error?.code === 'rate_limit_exceeded') {
                _keyCooldowns.set(apiKey, Date.now() + 45000);
                console.log(`Groq Key ${i + 1} rate limited. Trying next...`);
                continue;
            }

            if (data.choices && data.choices[0]?.message?.content) {
                console.log(`Groq API Success (${targetModel})!`);
                return data.choices[0].message.content;
            } else {
                console.error(`Groq error:`, data.error?.message || 'No content in response');
            }
        } catch (err) {
            console.error(`Groq Key ${i + 1} fetch error:`, err.message);
        }
    }
    return null;
}

// --- GEMINI & GROQ AI ENDPOINT ---
app.post('/api/gemini', async (req, res) => {
    try {
        const { prompt, isJson, taskType, provider } = req.body;

        // 1. GATHER ALL GEMINI KEYS
        const geminiKeys = [
            process.env.GEMINI_API_KEY_1,
            process.env.GEMINI_API_KEY_2,
            process.env.GEMINI_API_KEY_3,
            process.env.GEMINI_API_KEY_4,
            process.env.GEMINI_API_KEY_5
        ].filter(k => !!k);

        // 2. SYSTEM INSTRUCTION — single, universal, matches all task formats
        const systemText = [
            'You are EntryWala AI — expert tutor for Pakistan entry tests (MDCAT/ECAT/BCAT).',
            'CONTENT DEPTH RULE:',
            'Provide COMPREHENSIVE responses. For any topic, cover: 1. Core Definition, 2. Technical Properties/Laws, 3. Entry Test Shortcuts/Short Tricks (Mnemonics), and 4. Common Pitfalls.',
            'Always be thorough but efficient with words to maximize learning value.',
            '',
            'MATHEMATICAL EXPRESSIONS RULE:',
            'Use LaTeX ($...$ for inline, $$...$$ for display) for ALL math/science formulas.',
            'Use proper notation: \\frac{a}{b} for fractions, \\sqrt{x} for roots, ^ for exponents, _ for subscripts, and \\times for multiplication.',
            '',
            'TASK SPECIFIC RULES:',
            '1. FOR CHAT/EXPLANATION: You MUST provide both "english" and "urdu" fields in a single JSON object.',
            '2. FOR MCQS/MOCK TESTS: You MUST generate the EXACT NUMBER of questions requested. Return a JSON ARRAY of objects.',
            '3. Never leave required fields empty. Translate chat responses accurately.',
            '',
            'FORMATTING RULES:',
            '1. ABSOLUTELY NO MARKDOWN. Never use #, ##, ###, *, **, _, or [].',
            '2. Use the format "SECTION: Title Name" for headings. Use Title Case (Not all caps).',
            '3. Output ONLY valid raw JSON — no markdown fences, no backticks.',
        ].join('\n');

        let targetModel = 'gemini-3-flash-preview';
        let tokenLimit = 6000;

        if (taskType === 'mcq') {
            targetModel = 'gemini-3-flash-preview';
            tokenLimit = 3000;
        } else if (taskType === 'roadmap') {
            targetModel = 'gemini-2.5-flash';
            tokenLimit = 5000;
        } else if (taskType === 'mindmap') {
            targetModel = 'gemini-2.5-flash';
            tokenLimit = 4000;
        }

        // If explicitly requested groq provider, attempt Groq first
        if (provider === 'groq') {
            const groqResult = await callGroq(prompt, isJson, systemText, tokenLimit);
            if (groqResult) {
                let text = groqResult.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/g, '').trim();
                return res.json({ text });
            }
        }

        // Filter Gemini keys not on cooldown
        const now = Date.now();
        const availableKeys = geminiKeys.filter(k => now >= (_keyCooldowns.get(k) || 0));

        let data = null;
        let lastError = null;

        if (availableKeys.length > 0) {
            for (let i = 0; i < availableKeys.length; i++) {
                const apiKey = availableKeys[i];
                const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${apiKey}`;

                try {
                    const response = await fetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            systemInstruction: {
                                parts: [{ text: systemText }]
                            },
                            contents: [{ role: 'user', parts: [{ text: prompt }] }],
                            generationConfig: {
                                maxOutputTokens: tokenLimit,
                                temperature: 0.1,
                                ...(isJson ? { responseMimeType: 'application/json' } : {})
                            }
                        })
                    });

                    data = await response.json();

                    if (data.error && data.error.code === 429) {
                        _keyCooldowns.set(apiKey, Date.now() + 45000);
                        console.log(`Gemini Key ${i + 1} rate limited. Trying next key...`);
                        lastError = data.error;
                        continue;
                    }

                    if (data.error || !data.candidates) {
                        console.log(`Gemini Key ${i + 1} failed (${data.error?.message || 'No candidates'}). Trying next key...`);
                        lastError = data.error || { message: "No candidates generated" };
                        continue;
                    }

                    break;
                } catch (err) {
                    console.error(`Gemini Key ${i + 1} fetch error:`, err.message);
                    lastError = err;
                }
            }
        }

        // Extract Gemini result if successful
        if (data && data.candidates) {
            let resultText = data.candidates[0]?.content?.parts?.[0]?.text || '';
            resultText = resultText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/g, '').trim();
            return res.json({ text: resultText });
        }

        // FALLBACK TO GROQ IF GEMINI BUSY/FAILED
        console.log('Gemini unavailable or failed. Attempting fallback to Groq API...');
        const groqFallbackResult = await callGroq(prompt, isJson, systemText, tokenLimit);
        if (groqFallbackResult) {
            let resultText = groqFallbackResult.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/g, '').trim();
            return res.json({ text: resultText });
        }

        if (data && data.error) {
            return res.status(data.error.code || 500).json({ error: data.error.message });
        }

        return res.status(500).json({ error: lastError?.message || 'No response from AI.' });

    } catch (error) {
        console.error('Server Error:', error);
        res.status(500).json({ error: 'Backend Communication Error' });
    }
});

// Fallback to serve frontend index.html for all non-API routes
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 8080;
if (require.main === module) {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`EntryWala AI live on port ${PORT}`);
    });
}

module.exports = app;