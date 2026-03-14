const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'climatelens.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        createTables();
    }
});

function createTables() {
    db.serialize(() => {
        // Table for base activity data (emissions per unit)
        db.run(`CREATE TABLE IF NOT EXISTS activities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE,
            unit TEXT,
            co2_per_unit REAL,       -- kg CO2
            energy_per_unit REAL,    -- kWh
            waste_per_unit REAL,     -- kg waste
            category TEXT
        )`);

        // Table for eco-friendly suggestions
        db.run(`CREATE TABLE IF NOT EXISTS suggestions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            activity_id INTEGER,
            suggestion_text TEXT,
            co2_reduction_percentage REAL,
            FOREIGN KEY (activity_id) REFERENCES activities (id)
        )`);

        // Table for user history tracks
        db.run(`CREATE TABLE IF NOT EXISTS user_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            activity_name TEXT,
            input_value REAL,
            co2_impact REAL,
            energy_impact REAL,
            waste_impact REAL,
            score INTEGER,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        seedData();
    });
}

function seedData() {
    // Check if data exists before seeding
    db.get("SELECT COUNT(*) as count FROM activities", (err, row) => {
        if (err) {
            console.error("Error checking rows", err);
            return;
        }
        if (row.count === 0) {
            console.log("Seeding initial data...");
            const insertActivity = db.prepare(`INSERT INTO activities (name, unit, co2_per_unit, energy_per_unit, waste_per_unit, category) VALUES (?, ?, ?, ?, ?, ?)`);
            
            insertActivity.run("Driving a car", "km", 0.21, 0.5, 0, "Transport"); // Example: 0.21kg CO2/km
            insertActivity.run("Buying a plastic bottle", "bottle", 0.08, 0.1, 0.02, "Consumption"); 
            insertActivity.run("Ordering food delivery", "order", 1.5, 2.0, 0.1, "Food");
            insertActivity.run("Using electricity", "kWh", 0.4, 1.0, 0, "Energy");
            insertActivity.run("Eating a beef burger", "burger", 2.5, 3.0, 0.05, "Food");

            insertActivity.finalize();

            const insertSuggestion = db.prepare(`INSERT INTO suggestions (activity_id, suggestion_text, co2_reduction_percentage) VALUES (?, ?, ?)`);
            
            // Assuming IDs 1-5 based on insertion order
            insertSuggestion.run(1, "Use public transport or carpool", 70); // Driving
            insertSuggestion.run(1, "Ride a bicycle for short trips", 100);
            insertSuggestion.run(2, "Use a reusable water bottle", 100); // Plastic bottle
            insertSuggestion.run(3, "Cook a meal at home with local ingredients", 50); // Food delivery
            insertSuggestion.run(4, "Switch to LED bulbs and turn off appliances when not in use", 30); // Electricity
            insertSuggestion.run(5, "Try a plant-based meal alternative", 80); // Beef burger

            insertSuggestion.finalize();
            console.log("Initial data seeded successfully.");
        }
    });
}

module.exports = db;
