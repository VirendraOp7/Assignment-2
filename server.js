// i used chatgpt to comment the whole code
// Import the required modules
import express from "express";     // Web framework for creating server and routes
import fetch from "node-fetch";    // For making HTTP requests to APIs
import dotenv from "dotenv";       // For loading environment variables from a .env file

// Load environment variables from .env file into process.env
dotenv.config(); 

// Create an Express application
const app = express();

// Serve static files from the "public" folder (HTML, CSS, JS)
app.use(express.static("public"));


// ---------------------- WEATHER API ROUTE ----------------------
app.get("/api/weather", async (req, res) => {
    try {
        // Get the city from the query string (default to "calgary" if not provided)
        const { city = 'calgary' } = req.query;

        // Retrieve the weather API key from environment variables
        const apiKey = process.env.OWM_API_KEY;

        // Build the OpenWeatherMap API URL with metric units
        const url = `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${apiKey}&units=metric`;

        // Send request to OpenWeatherMap API
        const response = await fetch(url);

        // Parse the response into JSON format
        const data = await response.json();

        // Send the JSON data back to the client
        res.json(data);

    } catch {
        // If any error occurs, send a 500 (Internal Server Error) response
        res.status(500).json({ error: "Weather API error" });
    }
});


// ---------------------- CURRENCY API ROUTE ----------------------
app.get("/api/currency", async (req, res) => {
    try {
        // Get the base currency from the query string (default to "INR")
        const { base = 'INR' } = req.query;

        // Retrieve the currency API key from environment variables
        const apiKey = process.env.CURRENCY_API_KEY;

        // Build the currency API URL
        const url = `https://v6.exchangerate-api.com/v6/${apiKey}/pair/${base}`;

        // Send request to currency API
        const response = await fetch(url);

        // Parse the response into JSON format
        const data = await response.json();

        // Send the JSON data back to the client
        res.json(data);

    } catch {
        // If any error occurs, send a 500 (Internal Server Error) response
        res.status(500).json({ error: "Currency API error" });
    }
});


// ---------------------- SERVER START ----------------------
// Define the port to listen on (from .env or default to 3000)
const PORT = process.env.PORT || 3000;

// Start the server and log the URL
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
