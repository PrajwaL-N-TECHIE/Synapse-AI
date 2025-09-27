document.addEventListener('DOMContentLoaded', () => {
    const API_BASE_URL = 'http://127.0.0.1:5001';

    // --- Element Selectors ---
    const findSlotBtn = document.getElementById('find-slot-btn');
    const sendInviteBtn = document.getElementById('send-invite-btn');
    const meetingTypeSelect = document.getElementById('meeting-type');
    const slotResultDiv = document.getElementById('slot-result');
    const inviteSection = document.getElementById('invite-section');
    const agendaContainer = document.getElementById('agenda-container');
    const checklistDiv = document.getElementById('follow-up-checklist');
    const progressBar = document.getElementById('progress-bar');
    // Existing WOW Factor Selectors
    const briefingContainer = document.getElementById('briefing-container');
    const briefingPriyaDiv = document.getElementById('briefing-priya');
    const briefingMaxDiv = document.getElementById('briefing-max');
    const sentimentChartCanvas = document.getElementById('sentimentChart');
    const draftEmailBtn = document.getElementById('draft-email-btn');
    const emailContainer = document.getElementById('email-container');
    const emailContent = document.getElementById('email-content');

    // NEW WOW Factor Selectors (For Partnership Scorecard and Interceptor)
    const scorecardContainer = document.getElementById('scorecard-container');
    const interceptorBtn = document.getElementById('interceptor-btn');
    const interceptorTipDiv = document.getElementById('interceptor-tip');

    // NEW WOW Factor Selectors (For RAG Chatbot)
    const chatInput = document.getElementById('chat-input');
    const chatMessages = document.getElementById('chat-messages');
    const sendChatBtn = document.getElementById('send-chat-btn');
    const ragSourceDisplay = document.getElementById('rag-source-display');

    // NEW WOW Factor Selectors (For Decision Digest)
    const generateDigestBtn = document.getElementById('generate-digest-btn');
    const digestOutput = document.getElementById('digest-output');
    
    // NEW FEATURE SELECTORS (Topic Cluster Analysis)
    const topicTrendsContainer = document.createElement('div');
    topicTrendsContainer.id = 'topic-trends-container';
    topicTrendsContainer.style.marginTop = '20px';


    // --- State ---
    let followUpTasks = [];
    let sentimentChart = null; // To hold the chart instance

    // --- API Fetch Functions (OFS, Agenda, Briefing, Email) ---
    async function findOptimalSlot() {
        slotResultDiv.innerHTML = `<p class="placeholder">Analyzing calendars and biorhythms...</p>`;
        try {
            const response = await fetch(`${API_BASE_URL}/find_slot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ meeting_type: meetingTypeSelect.value })
            });
            const data = await response.json();
            displaySlot(data);
        } catch (error) {
            slotResultDiv.innerHTML = `<p class="placeholder error">Error finding slot. Is the API running?</p>`;
        }
    }

    async function generateAgenda() {
        agendaContainer.innerHTML = `<p class="placeholder">Generating data-driven agenda...</p>`;
        try {
            const response = await fetch(`${API_BASE_URL}/generate_agenda`);
            const data = await response.json();
            displayAgenda(data);
            
            // Call the function to load the new topic trends insight
            loadTopicTrends(); 

            // Call briefing (currently a stub/mock)
            generateBriefing();
        } catch (error) {
            agendaContainer.innerHTML = `<p class="placeholder error">Error generating agenda. Check API.</p>`;
        }
    }
    
    async function generateBriefing() {
        try {
            const response = await fetch(`${API_BASE_URL}/generate_briefing`);
            const data = await response.json();
            displayBriefing(data);
        } catch (error) {
            // Stub/Mock data for briefing if API call fails
            briefingPriyaDiv.innerHTML = `<div class="briefing-card"><h4>Briefing for Priya (Vendor Lead)</h4><ul><li>Contextual data goes here.</li></ul></div>`;
            briefingMaxDiv.innerHTML = `<div class="briefing-card"><h4>Briefing for Max (Distributor)</h4><ul><li>Contextual data goes here.</li></ul></div>`;
            briefingContainer.classList.remove('hidden');
        }
    }

    async function draftEmail() {
        draftEmailBtn.disabled = true;
        draftEmailBtn.textContent = 'Drafting...';
        try {
            const response = await fetch(`${API_BASE_URL}/draft_email`);
            const data = await response.json();
            displayEmail(data);
        } catch (error) {
            emailContainer.classList.remove('hidden');
            emailContent.textContent = `Error drafting email: Check API.`;
        } finally {
            draftEmailBtn.disabled = false;
            draftEmailBtn.textContent = '🚀 Draft AI Follow-up Email';
        }
    }

    async function loadInitialData() {
        try {
            checklistDiv.innerHTML = `<p class="placeholder">Loading tasks...</p>`;
            scorecardContainer.innerHTML = `<p class="placeholder">Loading scorecard...</p>`;

            const response = await fetch(`${API_BASE_URL}/get_initial_data`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            
            // Correctly map API 'status' string to local 'completed' boolean
            followUpTasks = data.follow_ups.map(task => ({ 
                ...task, 
                completed: task.status === 'completed',
                due_date: task.due_date || 'N/A' // Handle potential empty due dates safely
            })); 
            
            displaySentimentTimeline(data.transcript); 
            renderChecklist(); 
            loadPartnershipScorecard();

        } catch (error) {
            console.error("Error loading initial data. Is the Flask API running?", error);
            checklistDiv.innerHTML = `<p class="placeholder error">Error: Could not load data. Check console and API (http://127.0.0.1:5001).</p>`;
            scorecardContainer.innerHTML = `<p class="placeholder error">Error: Could not load data. Check console and API (http://127.0.0.1:5001).</p>`;
        }
    }

    // --- RAG Chatbot Functions ---

    function appendMessage(sender, text, isError = false) {
        const messageElement = document.createElement('div');
        messageElement.className = `chat-message ${sender} ${isError ? 'error-message' : ''}`;
        messageElement.innerHTML = `<strong>${sender === 'user' ? 'You' : 'AI'}:</strong> ${text}`;
        chatMessages.appendChild(messageElement);
        // Scroll to the latest message
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    async function sendChatMessageToRAG(query) {
        // Clear previous RAG source and hide
        ragSourceDisplay.classList.add('hidden');
        ragSourceDisplay.innerHTML = '';

        appendMessage('user', query);
        chatInput.value = '';
        sendChatBtn.disabled = true;

        appendMessage('ai', 'Thinking... (Contacting TinyLlama via Ollama)', true);
        
        try {
            const response = await fetch(`${API_BASE_URL}/rag_chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: query })
            });

            const data = await response.json();
            
            // Remove the 'thinking' message
            chatMessages.removeChild(chatMessages.lastChild); 

            if (data.response.includes("ERROR:")) {
                appendMessage('ai', data.response, true);
            } else {
                appendMessage('ai', data.response);
                
                // Display RAG Source
                if (data.source && data.source !== "No specific past meeting records found that match the query.") {
                    ragSourceDisplay.classList.remove('hidden');
                    ragSourceDisplay.innerHTML = `
                        <strong>AI's Knowledge Source (RAG Retrieval)</strong>
                        <pre>${data.source}</pre>
                    `;
                }
            }
        } catch (error) {
            console.error("RAG Chat Error:", error);
            // Remove the 'thinking' message and show fetch error
            if (chatMessages.lastChild) {
                 chatMessages.removeChild(chatMessages.lastChild);
            }
            appendMessage('ai', `Connection Error: Cannot reach API. Is Flask running?`, true);
        } finally {
            sendChatBtn.disabled = false;
        }
    }

    function handleChatInput(event) {
        // Check if Enter key was pressed or Send button clicked
        if (event.type === 'click' || (event.type === 'keydown' && event.key === 'Enter')) {
            const query = chatInput.value.trim();
            if (query) {
                sendChatMessageToRAG(query);
            }
        }
    }

    // --- NEW FEATURE 2: Topic Cluster Analysis ---
    async function loadTopicTrends() {
        // We'll insert this new container right after the Agenda for visual impact
        agendaContainer.after(topicTrendsContainer);
        topicTrendsContainer.innerHTML = `<p class="placeholder">Analyzing past transcripts for recurring issues...</p>`;

        try {
            // STUB/MOCK: Since the backend endpoint isn't ready, use mock data temporarily
            // const response = await fetch(`${API_BASE_URL}/get_topic_trends`);
            // const data = await response.json();
            
            const mockData = {
                "summary": "The team consistently struggles with technical and timeline issues.",
                "top_themes": [
                    {"theme": "Delivery Timeline Risk", "count": 4},
                    {"theme": "API Latency/Bugs", "count": 3},
                    {"theme": "Budget Conflicts", "count": 2}
                ]
            };
            
            displayTopicTrends(mockData);

        } catch (error) {
            topicTrendsContainer.innerHTML = `<p class="placeholder error">Error loading Topic Trends. Check API.</p>`;
        }
    }

    function displayTopicTrends(data) {
        let html = '<h3>🚨 Recurring Risk Themes (Unresolved Issues)</h3>';
        html += `<p style="font-size: 0.9em; margin-top: -10px;">${data.summary}</p>`;
        html += '<ul style="list-style-type: none; padding: 0;">';
        
        data.top_themes.forEach(theme => {
            html += `
                <li style="margin-bottom: 5px; background-color: #ffe0e0; padding: 5px 10px; border-radius: 4px; color: #cc0000;">
                    <strong>${theme.theme}</strong> mentioned ${theme.count} times in past meetings.
                </li>
            `;
        });
        
        html += '</ul>';
        topicTrendsContainer.innerHTML = html;
    }
    // --- END NEW FEATURE 2 ---

    // NEW FEATURE 1: Partnership Scorecard Load
    async function loadPartnershipScorecard() {
        try {
            const response = await fetch(`${API_BASE_URL}/get_partnership_scorecard`);
            const data = await response.json();
            displayScorecard(data);
        } catch (error) {
            scorecardContainer.innerHTML = `<p class="placeholder error">Error loading Scorecard. Check API.</p>`;
        }
    }

    // NEW FEATURE 2: Real-Time Risk Interceptor Trigger
    async function triggerRiskInterceptor() {
        interceptorBtn.disabled = true;
        interceptorBtn.textContent = 'Analyzing Response...';
        interceptorTipDiv.classList.add('hidden'); 
        interceptorTipDiv.innerHTML = ''; 

        
        try {
            const response = await fetch(`${API_BASE_URL}/get_interception_tip`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // SCENARIO: Max (Relationship-focused) raises a problem 
                body: JSON.stringify({ speaker: 'Max (DE)', topic: 'delivery timeline risk' })
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`API returned status ${response.status}: ${errorText}`);
            }
            
            const responseText = await response.text();
            if (!responseText) {
                throw new Error("API returned an empty response text.");
            }
            const data = JSON.parse(responseText); // Explicitly parse JSON
            
            displayInterceptorTip(data);

        } catch (error) {
            // FIX: Display a comprehensive error message in the interceptor box
            console.error("Error during interception simulation:", error);
            interceptorTipDiv.classList.remove('hidden');
            interceptorTipDiv.style.backgroundColor = '#f8d7da'; 
            
            let message = error.message;
            if (error.message.includes('Failed to fetch')) {
                message = "Failed to connect to Flask API. **Is your server running on http://127.0.0.1:5001?**";
            } else if (error.message.includes('API returned status 404')) {
                message = "404 Error: The `/get_interception_tip` endpoint is missing in `api.py`.";
            }
            
            interceptorTipDiv.innerHTML = `
                🚨 **ERROR!** Interception failed.<br>
                Please check your console for details.<br>
                Console Error: <em>${message}</em>
            `;
        } finally {
            interceptorBtn.disabled = false;
            interceptorBtn.textContent = '🚨 Simulate Conflict: Max Raises a Problem';
        }
    }

    // NEW FINAL FEATURE: Decision Digest Generation
    async function generateDecisionDigest() {
        generateDigestBtn.disabled = true;
        generateDigestBtn.textContent = 'Analyzing Records...';
        digestOutput.innerHTML = '';
        digestOutput.classList.remove('hidden');

        // Specialized prompt to force the RAG model to act as an executive summarizer
        const query = "Summarize all key decisions made and all pending follow-up tasks (owner and due date) from all past meetings into a clear, numbered executive digest.";
        
        try {
            // Reusing the RAG endpoint, but with a highly specialized prompt
            const response = await fetch(`${API_BASE_URL}/rag_chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: query })
            });

            const data = await response.json();

            // Display the output
            digestOutput.innerHTML = `
                <h4>Executive Decision Digest:</h4>
                <pre>${data.response}</pre>
                <p class="rag-note" style="font-size: 0.9em; margin-top: 10px;">
                    <strong style="color: #f39c12;">AI Source:</strong> Decisions synthesized from historical records.
                </p>
            `;
            
            // Handle Ollama/API errors explicitly in the output box
            if (data.response.includes("ERROR:") || data.response.includes("Could not connect to Ollama")) {
                digestOutput.innerHTML = `<p class="placeholder error">Error generating digest: ${data.response}</p>`;
            }

        } catch (error) {
            console.error("Digest generation error:", error);
            digestOutput.innerHTML = `<p class="placeholder error">Fatal error connecting to API for digest generation. Check console.</p>`;
        } finally {
            generateDigestBtn.disabled = false;
            generateDigestBtn.textContent = '📰 Generate Decision Digest';
        }
    }


    // --- DOM Update Functions (Display) ---
    function displaySlot(data) {
        if (data && data.chennai_time) {
            slotResultDiv.innerHTML = `
                <p><strong>Optimal Slot Found (Score: ${data.score})</strong></p>
                <p><strong>Zoho (Chennai):</strong> ${data.chennai_time}</p>
                <p><strong>Distributor (Berlin):</strong> ${data.berlin_time}</p>
            `;
            inviteSection.classList.remove('hidden');
        } else {
            slotResultDiv.innerHTML = `<p class="placeholder">No suitable overlapping slots found.</p>`;
            inviteSection.classList.add('hidden');
        }
    }

    function displayAgenda(data) {
        agendaContainer.innerHTML = `
            <h3>${data.meeting_title}</h3>
            <p><strong>Attendees:</strong> ${data.attendees.join(', ')}</p>
            <h4>Pre-Meeting Context:</h4>
            <ul>${data.pre_meeting_context.map(item => `<li>- ${item}</li>`).join('')}</ul>
            <h4>Data-Driven Agenda Items:</h4>
            <ul>${data.data_driven_agenda_items.map(item => `<li>${item.replace(/\*(.*?)\*/g, '<strong>$1</strong>')}</li>`).join('')}</ul>
            <p><em>${data.ai_generated_notes}</em></p>
        `;
    }
    
    function displayBriefing(data) {
        briefingPriyaDiv.innerHTML = `
            <div class="briefing-card">
                <h4>Briefing for Priya (Vendor Lead)</h4>
                <ul>${data['Priya (IN)'].map(item => `<li>${item}</li>`).join('')}</ul>
            </div>
        `;
        briefingMaxDiv.innerHTML = `
            <div class="briefing-card">
                <h4>Briefing for Max (Distributor)</h4>
                <ul>${data['Max (DE)'].map(item => `<li>${item}</li>`).join('')}</ul>
            </div>
        `;
        briefingContainer.classList.remove('hidden');
    }

    function displaySentimentTimeline(transcript) {
        if (sentimentChart) {
            sentimentChart.destroy(); 
        }
        
        const labels = transcript.map((_, index) => `Turn ${index + 1}`);
        const dataPoints = transcript.map(item => {
            if (item.sentiment === 'positive') return 1;
            if (item.sentiment === 'negative') return -1;
            return 0;
        });

        sentimentChart = new Chart(sentimentChartCanvas, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Conversation Sentiment',
                    data: dataPoints,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52, 152, 219, 0.2)',
                    fill: true,
                    tension: 0.4,
                    pointRadius: 5,
                    pointBackgroundColor: (context) => {
                        const value = context.raw;
                        if (value > 0) return '#27ae60'; // Positive
                        if (value < 0) return '#e74c3c'; // Negative
                        return '#95a5a6'; // Neutral
                    }
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        ticks: {
                            callback: function(value) {
                                if (value === 1) return 'Positive 😊';
                                if (value === -1) return 'Negative 😟';
                                if (value === 0) return 'Neutral 😐';
                            }
                        },
                        min: -1.5,
                        max: 1.5
                    }
                }
            }
        });
    }
    
    function displayEmail(data) {
        emailContent.textContent = data.body;
        emailContainer.classList.remove('hidden');
    }

    function renderChecklist() {
        checklistDiv.innerHTML = ''; 
        
        if (followUpTasks.length === 0) {
            checklistDiv.innerHTML = `<p class="placeholder">No follow-up tasks currently assigned.</p>`;
        }

        followUpTasks.forEach((task, index) => {
            const item = document.createElement('div');
            item.className = 'checklist-item';
            
            if (task.completed) item.classList.add('completed'); 

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = task.completed;
            checkbox.id = `task-${index}`;

            checkbox.addEventListener('change', () => {
                followUpTasks[index].completed = checkbox.checked; 
                item.classList.toggle('completed'); 
                updateProgress(); 
            });

            const label = document.createElement('label');
            label.setAttribute('for', `task-${index}`);
            label.textContent = `${task.task} (Owner: ${task.owner} | Due: ${task.due_date})`; 
            
            item.appendChild(checkbox);
            item.appendChild(label);
            checklistDiv.appendChild(item);
        });
        
        updateProgress();
    }
    
    function updateProgress() {
        const completedCount = followUpTasks.filter(t => t.completed).length;
        const totalCount = followUpTasks.length;

        if (totalCount === 0) {
            progressBar.style.width = '0%';
            progressBar.textContent = '0%';
            return;
        }

        const progressPercentage = (completedCount / totalCount) * 100;
        progressBar.style.width = `${progressPercentage}%`;
        progressBar.textContent = `${Math.round(progressPercentage)}%`;
        if (progressPercentage === 100) { console.log("🎉 All tasks completed!"); }
    }

    function displayScorecard(data) {
        let html = `<div id="scorecard-summary">${data.summary}</div>`;
        data.scorecard.forEach(item => {
            const color = item.score_pct < 60 ? '#e74c3c' : '#2ecc71';
            
            html += `
                <div class="scorecard-item">
                    <span>${item.owner}</span>
                    <div class="score-bar-bg">
                        <div class="score-bar" style="width: ${item.score_pct}%; background-color: ${color};"></div>
                    </div>
                    <span>${item.score_pct}% Complete (${item.completed}/${item.total})</span>
                </div>
            `;
        });
        scorecardContainer.innerHTML = html;
    }

    function displayInterceptorTip(data) {
        // Reset background if it was an error
        interceptorTipDiv.classList.remove('hidden');
        interceptorTipDiv.style.backgroundColor = '#f8d7da'; 
        
        interceptorTipDiv.innerHTML = `
            🚨 **INTERCEPTION ALERT!**<br>
            <strong>${data.speaker}</strong> just raised a negative point about <strong>${data.topic}</strong>.<br>
            <p style="margin-top: 5px;">${data.tip.replace(/\*(.*?)\*/g, '<strong>$1</strong>')}</p>
        `;
    }

    // --- Event Listeners ---
    findSlotBtn.addEventListener('click', findOptimalSlot);
    sendInviteBtn.addEventListener('click', generateAgenda);
    draftEmailBtn.addEventListener('click', draftEmail);
    interceptorBtn.addEventListener('click', triggerRiskInterceptor); 
    
    // NEW RAG CHAT EVENT LISTENERS
    sendChatBtn.addEventListener('click', handleChatInput);
    chatInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault(); // Prevent newline in input
            handleChatInput(event);
        }
    });

    // NEW FINAL FEATURE LISTENER: Decision Digest
    generateDigestBtn.addEventListener('click', generateDecisionDigest); 


    // --- Initial Load ---
    loadInitialData();
});