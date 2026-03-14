document.addEventListener('DOMContentLoaded', () => {
    // --- Configuration ---
    // Assuming backend runs on same host/port if served statically, 
    // or specify absolute URL if frontend/backend are separate.
    const API_BASE = '/api'; 

    // --- DOM Elements ---
    const activitySelect = document.getElementById('activitySelect');
    const unitDisplay = document.getElementById('unitDisplay');
    const impactForm = document.getElementById('impactForm');
    const calculateBtn = document.getElementById('calculateBtn');
    const loadingSpinner = document.getElementById('loadingSpinner');
    const btnText = calculateBtn.querySelector('span');
    
    const resultsPanel = document.getElementById('resultsPanel');
    const scoreProgress = document.getElementById('scoreProgress');
    const scoreValue = document.getElementById('scoreValue');
    const co2Result = document.getElementById('co2Result');
    const energyResult = document.getElementById('energyResult');
    const wasteResult = document.getElementById('wasteResult');
    const suggestionsList = document.getElementById('suggestionsList');
    
    const historyTableBody = document.getElementById('historyTableBody');
    const refreshHistoryBtn = document.getElementById('refreshHistoryBtn');

    // Global state to store fetched activities
    let activitiesData = [];

    // --- Initialization ---
    init();

    async function init() {
        await fetchActivities();
        await fetchHistory();
        
        // Setup event listeners
        activitySelect.addEventListener('change', handleActivityChange);
        impactForm.addEventListener('submit', handleFormSubmit);
        refreshHistoryBtn.addEventListener('click', fetchHistory);
    }

    // --- API Calls & Interaction Logic ---

    // 1. Fetch available activities for the dropdown
    async function fetchActivities() {
        try {
            const res = await fetch(`${API_BASE}/activities`);
            if (!res.ok) throw new Error('Failed to fetch activities');
            
            activitiesData = await res.json();
            
            // Populate select dropdown
            activitySelect.innerHTML = '<option value="" disabled selected>Choose an activity...</option>';
            
            // Group activities by category optionally, or just list them
            const categories = [...new Set(activitiesData.map(a => a.category))];
            
            categories.forEach(category => {
                const optgroup = document.createElement('optgroup');
                optgroup.label = category;
                
                const categoryActivities = activitiesData.filter(a => a.category === category);
                categoryActivities.forEach(activity => {
                    const option = document.createElement('option');
                    option.value = activity.name;
                    option.textContent = activity.name;
                    optgroup.appendChild(option);
                });
                
                activitySelect.appendChild(optgroup);
            });
            
        } catch (error) {
            console.error(error);
            showToast('Error loading activities. Ensure the server is running.', 'error');
        }
    }

    // Handle dropdown selection change to update unit label
    function handleActivityChange(e) {
        const selectedActivityName = e.target.value;
        const activity = activitiesData.find(a => a.name === selectedActivityName);
        if (activity) {
            unitDisplay.textContent = activity.unit;
            // Add a subtle animation to highlight unit change
            unitDisplay.style.opacity = '0';
            setTimeout(() => {
                unitDisplay.style.opacity = '1';
                unitDisplay.style.transition = 'opacity 0.3s ease';
            }, 50);
        }
    }

    // 2. Submit form to calculate impact
    async function handleFormSubmit(e) {
        e.preventDefault();
        
        const activityName = activitySelect.value;
        const inputValue = parseFloat(document.getElementById('inputValue').value);

        if (!activityName || isNaN(inputValue)) {
            showToast('Please select an activity and enter a valid number.', 'error');
            return;
        }

        setLoading(true);

        try {
            const res = await fetch(`${API_BASE}/calculate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activityName, inputValue })
            });

            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.error || 'Calculation failed');
            }

            const data = await res.json();
            displayResults(data);
            
            // Background update history since we just added a new entry
            setTimeout(fetchHistory, 1000); 

        } catch (error) {
            console.error(error);
            showToast(error.message, 'error');
        } finally {
            setLoading(false);
        }
    }

    function setLoading(isLoading) {
        if (isLoading) {
            btnText.style.display = 'none';
            loadingSpinner.classList.remove('hidden');
            calculateBtn.disabled = true;
            calculateBtn.style.opacity = '0.8';
        } else {
            btnText.style.display = 'block';
            loadingSpinner.classList.add('hidden');
            calculateBtn.disabled = false;
            calculateBtn.style.opacity = '1';
        }
    }

    // 3. Display Results in UI
    function displayResults(data) {
        // Unhide results panel
        resultsPanel.classList.remove('hidden');
        
        // Scroll to results smoothly (mobile friendly)
        if(window.innerWidth < 900) {
            setTimeout(() => {
                resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }

        // --- Animate Score ---
        const targetScore = data.sustainabilityScore;
        animateValue(scoreValue, parseInt(scoreValue.textContent) || 0, targetScore, 1500);
        
        // Update SVG circle stroke-dasharray (max is 100)
        // SVG circle path length is roughly 100 in this configuration
        setTimeout(() => {
            scoreProgress.setAttribute('stroke-dasharray', `${targetScore}, 100`);
            
            // Change stroke color based on score
            if (targetScore >= 70) {
                scoreProgress.style.stroke = 'var(--accent-primary)'; // Green
            } else if (targetScore >= 40) {
                scoreProgress.style.stroke = 'var(--accent-warning)'; // Yellow
            } else {
                scoreProgress.style.stroke = 'var(--accent-danger)'; // Red
            }
        }, 100);

        // --- Update Metrics with tiny count-up animation ---
        animateValue(co2Result, 0, parseFloat(data.impact.co2), 1000, true);
        animateValue(energyResult, 0, parseFloat(data.impact.energy), 1000, true);
        animateValue(wasteResult, 0, parseFloat(data.impact.waste), 1000, true);

        // --- Populate Suggestions ---
        suggestionsList.innerHTML = '';
        if (data.suggestions && data.suggestions.length > 0) {
            data.suggestions.forEach((s, index) => {
                const li = document.createElement('li');
                li.className = 'suggestion-item';
                li.style.animationDelay = `${index * 0.15}s`;
                
                li.innerHTML = `
                    ${s.text}
                    <span title="Potential reduction">- ${s.reductionPercentage}% CO₂</span>
                `;
                suggestionsList.appendChild(li);
            });
        } else {
            suggestionsList.innerHTML = '<li class="suggestion-item">No specific suggestions for this amount. Keep up the good work!</li>';
        }
    }

    // 4. Fetch and Display History
    async function fetchHistory() {
        const icon = refreshHistoryBtn;
        icon.style.transform = 'rotate(360deg)';
        
        try {
            const res = await fetch(`${API_BASE}/history`);
            if (!res.ok) throw new Error('Failed to load history');
            
            const history = await res.json();
            
            historyTableBody.innerHTML = '';
            
            if (history.length === 0) {
                historyTableBody.innerHTML = '<tr><td colspan="6" class="text-center text-secondary">No history found yet. Make a calculation!</td></tr>';
                return;
            }

            history.forEach(item => {
                const tr = document.createElement('tr');
                
                // Format date nicely
                const date = new Date(item.timestamp);
                const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const dateString = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
                
                // Score pill class styling
                let scoreClass = 'score-low';
                if (item.score >= 70) scoreClass = 'score-high';
                else if (item.score >= 40) scoreClass = 'score-med';

                // Find activity unit from global data if possible
                const activityInfo = activitiesData.find(a => a.name === item.activity_name);
                const unit = activityInfo ? activityInfo.unit : '';
                
                tr.innerHTML = `
                    <td><strong>${item.activity_name}</strong></td>
                    <td>${item.input_value} ${unit}</td>
                    <td>${item.co2_impact.toFixed(1)}</td>
                    <td>${item.energy_impact.toFixed(1)}</td>
                    <td><span class="history-score ${scoreClass}">${item.score}</span></td>
                    <td class="history-time">${dateString}, ${timeString}</td>
                `;
                historyTableBody.appendChild(tr);
            });
            
        } catch (error) {
            console.error(error);
            showToast('Unable to load history.', 'error');
        } finally {
            setTimeout(() => { icon.style.transform = ''; }, 300);
        }
    }

    // --- Utilities ---

    // Number counting animation
    function animateValue(obj, start, end, duration, isFloat = false) {
        let startTimestamp = null;
        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            
            // easeOutQuart curve
            const easeProgress = 1 - Math.pow(1 - progress, 4);
            const current = start + easeProgress * (end - start);
            
            obj.innerHTML = isFloat ? current.toFixed(2) : Math.floor(current);
            
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                obj.innerHTML = isFloat ? end.toFixed(2) : end; // Ensure final exact value
            }
        };
        window.requestAnimationFrame(step);
    }

    // Simple toast notification system (could be expanded)
    function showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%);
            background: ${type === 'error' ? 'var(--accent-danger)' : 'var(--glass-bg)'};
            color: white;
            padding: 12px 24px;
            border-radius: 8px;
            z-index: 1000;
            box-shadow: var(--glass-shadow);
            border: 1px solid rgba(255,255,255,0.2);
            opacity: 0;
            transition: opacity 0.3s ease;
        `;
        
        document.body.appendChild(toast);
        
        // Trigger reflow
        void toast.offsetWidth;
        toast.style.opacity = '1';

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
});
