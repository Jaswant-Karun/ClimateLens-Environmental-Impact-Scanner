const express = require('express');
const cors = require('cors');
const db = require('./database');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// API Endpoint: Calculate Impact
app.post('/api/calculate', (req, res) => {
    const { activityName, inputValue } = req.body;

    if (!activityName || !inputValue || isNaN(inputValue)) {
        return res.status(400).json({ error: "Invalid input. Please provide activityName and a numeric inputValue." });
    }

    // 1. Fetch base activity data
    db.get("SELECT * FROM activities WHERE name = ?", [activityName], (err, row) => {
        if (err) {
            return res.status(500).json({ error: "Database error fetching activity." });
        }
        if (!row) {
            return res.status(404).json({ error: "Activity not found." });
        }

        // 2. Calculate impact
        const co2Impact = row.co2_per_unit * inputValue;
        const energyImpact = row.energy_per_unit * inputValue;
        const wasteImpact = row.waste_per_unit * inputValue;
        
        // 3. Calculate sustainability score (0-100 logic, simple inverse of CO2 for demo)
        // Adjust the scaling factor as needed. Here, 10kg CO2 = score of 50. Let's make it out of 100.
        // Formula: max(0, 100 - (co2Impact / max_expected_co2) * 100)
        // Let's use a simpler heuristic for the score
        let score = Math.max(0, 100 - (co2Impact * 5)); 
        if(score < 5) score = 5; // Minimum score of 5 for visually appealing gauge
        score = Math.round(score);

        // 4. Fetch suggestions
        db.all("SELECT suggestion_text, co2_reduction_percentage FROM suggestions WHERE activity_id = ?", [row.id], (suggestErr, suggestions) => {
            if (suggestErr) {
                console.error("Error fetching suggestions:", suggestErr);
                suggestions = []; // Default to empty if error
            }

            // Calculate reduced emissions for suggestions
            const processedSuggestions = suggestions.map(s => ({
                 text: s.suggestion_text,
                 reductionPercentage: s.co2_reduction_percentage,
                 reducedCo2: (co2Impact * (1 - (s.co2_reduction_percentage / 100))).toFixed(2)
            }));

            const result = {
                activity: activityName,
                inputValue: inputValue,
                unit: row.unit,
                impact: {
                    co2: co2Impact.toFixed(2), // kg
                    energy: energyImpact.toFixed(2), // kWh
                    waste: wasteImpact.toFixed(2) // kg
                },
                sustainabilityScore: score,
                suggestions: processedSuggestions
            };

            // 5. Save to history (fire and forget for this simple implementation)
            db.run(`INSERT INTO user_history (activity_name, input_value, co2_impact, energy_impact, waste_impact, score) 
                    VALUES (?, ?, ?, ?, ?, ?)`, 
                    [activityName, inputValue, co2Impact, energyImpact, wasteImpact, score]);

            res.json(result);
        });
    });
});

// API Endpoint: Get History
app.get('/api/history', (req, res) => {
    db.all("SELECT * FROM user_history ORDER BY timestamp DESC LIMIT 10", (err, rows) => {
        if (err) {
            return res.status(500).json({ error: "Database error fetching history." });
        }
        res.json(rows);
    });
});

// API Endpoint: Get available activities for dropdown
app.get('/api/activities', (req, res) => {
    db.all("SELECT name, unit, category FROM activities", (err, rows) => {
        if (err) {
            return res.status(500).json({ error: "Database error fetching activities." });
        }
        res.json(rows);
    });
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
