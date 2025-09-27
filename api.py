import json
import pandas as pd
from datetime import datetime, timedelta
import pytz
from flask import Flask, jsonify, request
from flask_cors import CORS
import requests # Used for communicating with the local Ollama API

# --- SOLUTION CLASS (AI LOGIC) ---
class Solution:
    def get_focus_score(self, local_hour: int, meeting_type: str) -> int:
        if meeting_type == "Quarterly Business Review":
            if 9 <= local_hour <= 12: return 10
            elif 13 <= local_hour <= 15: return 6
            else: return 3
        else:
            if 9 <= local_hour <= 16: return 8
            else: return 4

    def find_optimal_focus_slot(self, calendar_data: dict, meeting_type: str, duration_minutes: int = 60) -> dict:
        attendees = {"zoho_chennai": "Asia/Kolkata", "german_distributor": "Europe/Berlin"}
        # Ensure that the ISO 8601 strings are correctly parsed as offset-aware datetime objects
        parsed_slots = {p: [(datetime.fromisoformat(s['start']), datetime.fromisoformat(s['end'])) for s in d] for p, d in calendar_data.items()}
        potential_slots = []
        duration = timedelta(minutes=duration_minutes)
        
        for s1_start, s1_end in parsed_slots["zoho_chennai"]:
            for s2_start, s2_end in parsed_slots["german_distributor"]:
                overlap_start, overlap_end = max(s1_start, s2_start), min(s1_end, s2_end)
                current_slot_start = overlap_start
                
                while current_slot_start + duration <= overlap_end:
                    # Score calculation is based on the local time hour of each attendee
                    score = sum(self.get_focus_score(current_slot_start.astimezone(pytz.timezone(tz)).hour, meeting_type) for p, tz in attendees.items())
                    potential_slots.append({"slot_start": current_slot_start, "score": score})
                    current_slot_start += timedelta(minutes=15)
                        
        if not potential_slots: return {}
        
        best_slot = max(potential_slots, key=lambda x: x['score'])
        slot_start_utc = best_slot['slot_start'].astimezone(pytz.utc) # Convert best slot back to UTC for consistent display
        
        return {
            "start_utc": slot_start_utc.isoformat(), 
            "score": best_slot['score'],
            "chennai_time": slot_start_utc.astimezone(pytz.timezone('Asia/Kolkata')).strftime('%Y-%m-%d %H:%M'),
            "berlin_time": slot_start_utc.astimezone(pytz.timezone('Europe/Berlin')).strftime('%Y-%m-%d %H:%M')
        }
        
    def analyze_sentiment(self, transcript: list) -> dict:
        positive_keywords = ["great", "excited", "positive", "success", "excellent", "superb"]
        negative_keywords = ["concern", "issue", "problem", "decline", "late", "unacceptable", "bottleneck", "frustrated"]
        sentiment_scores = {"positive": 0, "negative": 0, "neutral": 0}
        
        for item in transcript:
            line = item['line'].lower()
            if any(word in line for word in positive_keywords):
                sentiment_scores['positive'] += 1
            elif any(word in line for word in negative_keywords):
                sentiment_scores['negative'] += 1
            else:
                sentiment_scores['neutral'] += 1
        return sentiment_scores

    # --- FEATURE 1: CUSTOMER RISK INSIGHT ---
    def find_customer_risk_insight(self, sales_data: pd.DataFrame) -> str:
        target_customer = 'NewCorp Inc.'
        latest_month = sales_data['month'].iloc[-1]
        
        latest_sales_for_customer = sales_data[
            (sales_data['customer'] == target_customer) & 
            (sales_data['month'] == latest_month)
        ]
        
        if latest_sales_for_customer.empty or latest_sales_for_customer['licenses_sold'].sum() == 0:
            historical_sales = sales_data[sales_data['customer'] == target_customer]
            
            if not historical_sales.empty:
                last_sale_month = historical_sales.iloc[-1]['month']
                
                if last_sale_month != latest_month:
                    return f"2. **CUSTOMER RISK ALERT:** Zero sales activity detected from key client **{target_customer}** since **{last_sale_month}**. Must discuss immediate outreach plan. (AI-powered insight)."

        return "2. *Promotional Planning:* Review marketing material timeline and next steps."

    # --- FEATURE 2: TOPIC CLUSTER ANALYSIS (NEW) ---
    def analyze_topic_trends(self, past_meetings: list) -> dict:
        """Analyzes past meeting content to find recurring negative topics."""
        
        theme_keywords = {
            "Delivery Timeline Risk": ["late", "timeline", "delivery", "expedited", "delay"],
            "API Latency/Bugs": ["latency", "bug", "technical", "api", "refactor", "bottleneck"],
            "Budget Conflicts": ["budget", "cost", "unacceptable", "discount", "price"]
        }
        
        theme_counts = {theme: 0 for theme in theme_keywords}
        
        all_text = ""
        for meeting in past_meetings:
            all_text += meeting.get('outcome', '').lower() + " "
            for line in meeting.get('transcript', []):
                # Analyze lines that were marked negative/neutral for problems
                if line.get('sentiment') in ['negative', 'neutral']:
                    all_text += line['line'].lower() + " "
                    
        # Count occurrences of keywords for each theme
        for theme, keywords in theme_keywords.items():
            for keyword in keywords:
                theme_counts[theme] += all_text.count(keyword)

        # Filter out themes with zero mentions and sort them
        top_themes = [
            {"theme": t, "count": c} 
            for t, c in theme_counts.items() if c > 0
        ]
        top_themes.sort(key=lambda x: x['count'], reverse=True)
        
        if not top_themes:
            summary = "No recurring risks detected across past meetings. Focus remains high-level strategy."
        elif len(top_themes) == 1:
            summary = f"The primary recurring challenge is **{top_themes[0]['theme']}**."
        else:
            summary = f"The team consistently struggles with **{top_themes[0]['theme']}** and **{top_themes[1]['theme']}**."

        return {"summary": summary, "top_themes": top_themes[:3]}
    # ------------------------------------------------------------------


    # --- AGENDA GENERATION (DYNAMIC INSIGHT ENGINE) ---
    def generate_qbr_agenda(self, past_meetings: list, sales_data: pd.DataFrame) -> dict:
        last_meeting = past_meetings[0]
        context = [f"Based on our last meeting on {last_meeting['date']}, the team agreed to launch 'Product X' with a 3-month promotional campaign.", "A follow-up task was assigned to Max (DE) to share market feedback from key clients."]
        
        # --- INSIGHT 1: Product X Decline Check ---
        product_x_sales = sales_data[sales_data['product'] == 'Product X']
        key_agenda_item_1 = "1. *Review Quarterly Performance:* A general review of sales trends and customer feedback."
        if len(product_x_sales) >= 3:
            avg_sales = product_x_sales.iloc[-3:-1]['licenses_sold'].mean() 
            latest_sales = product_x_sales.iloc[-1]['licenses_sold']
            
            if latest_sales < avg_sales * 0.95: 
                decline = ((avg_sales - latest_sales) / avg_sales) * 100
                key_agenda_item_1 = f"1. **Address Critical Threat:** Discuss the recent *{decline:.0f}% decline in Product X sales* and formulate a recovery plan. (AI-powered insight)."
        
        # --- INSIGHT 2: High-Value Customer Risk ---
        key_agenda_item_2 = self.find_customer_risk_insight(sales_data)
        
        agenda_items = [
            key_agenda_item_1, 
            key_agenda_item_2,
            "3. *Address Open Follow-Ups:* Status update on the market feedback task from the last meeting.", 
            "4. *Strategic Planning:* Brainstorm initiatives for the upcoming quarter based on the key insight.", 
            "5. *Action & Next Steps:* Define clear responsibilities and a timeline."
        ]
        
        return {"meeting_title": "QBR: Performance & Forward Planning", "pre_meeting_context": context, "data_driven_agenda_items": agenda_items, "attendees": ["Priya (IN) - Zoho Lead", "Max (DE) - German Distributor"], "ai_generated_notes": "This agenda was automatically generated by dynamically analyzing the latest sales data."}
    
    # --- RAG RETRIEVAL (Simulation) ---
    def find_relevant_snippet(self, query: str, past_meetings: list) -> str:
        """Simulates RAG retrieval by finding meeting content relevant to the query."""
        search_terms = query.lower().split()
        relevant_snippets = []
        
        # Search meeting outcomes
        for meeting in past_meetings:
            outcome = meeting.get('outcome', '').lower()
            if any(term in outcome for term in search_terms):
                relevant_snippets.append(f"Outcome from {meeting['topic']} ({meeting['date']}): {meeting['outcome']}")

            # Search meeting transcript lines
            for line in meeting.get('transcript', []):
                text = line['line'].lower()
                if any(term in text for term in search_terms):
                    relevant_snippets.append(f"Transcript from {meeting['topic']} ({meeting['date']}): {line['speaker']} said: '{line['line']}'")

        if not relevant_snippets:
            return "No specific past meeting records found that match the query."
        
        # Combine the top 2 unique snippets for RAG context
        return "\n---\n".join(list(dict.fromkeys(relevant_snippets))[:2])
    
    # --- REAL-TIME RISK INTERCEPTOR ---
    def generate_interception_tip(self, past_meeting: dict, current_speaker: str, negative_topic: str) -> dict:
        speaker_details = next((p for p in past_meeting['participant_details'] if p['name'] == current_speaker), None)
        style = speaker_details['style'] if speaker_details else 'Standard'
        
        if style == 'Relationship-focused':
            tip = f"INTERCEPT: Max (DE) has a *Relationship-focused* style. Acknowledge his {negative_topic} personally before discussing data."
        elif style == 'Data-driven':
            tip = f"INTERCEPT: Priya (IN) has a *Data-driven* style. Immediately provide a specific metric or plan to counter the {negative_topic}."
        else:
            tip = f"INTERCEPT: A negative point about '{negative_topic}' was raised. Use active listening to diffuse the tension."
            
        return {"speaker": current_speaker, "topic": negative_topic, "tip": tip}

    # --- CROSS-MEETING TREND ANALYZER ---
    def analyze_partnership_trends(self, follow_ups: pd.DataFrame) -> dict:
        completed_tasks = follow_ups[follow_ups['status'] == 'completed'].groupby('owner').size().reset_index(name='completed')
        all_tasks = follow_ups.groupby('owner').size().reset_index(name='total')
        scorecard_df = pd.merge(all_tasks, completed_tasks, on='owner', how='left').fillna(0)
        scorecard_df['pending'] = scorecard_df['total'] - scorecard_df['completed']
        scorecard_df['score_pct'] = (scorecard_df['completed'] / scorecard_df['total'] * 100).round(1)
        
        scorecard = scorecard_df.to_dict('records')
        
        # Simple comparison logic for the first two owners in the DataFrame
        if len(scorecard) >= 2:
            owner1 = scorecard[0]['owner']
            owner2 = scorecard[1]['owner']
            score1 = scorecard[0]['score_pct']
            score2 = scorecard[1]['score_pct']

            if score1 < score2:
                 summary = f"Risk Flag: {owner1} has a lower completion rate ({score1}%) than {owner2} ({score2}%). Prioritize their pending tasks."
            elif score1 > score2:
                 summary = f"Success: {owner1} is highly reliable ({score1}%). Use them as a case study for follow-up discipline."
            else:
                 summary = "Follow-up performance is balanced across the two key owners."
        else:
            summary = "Insufficient data to compare key owners."

        return {"scorecard": scorecard, "summary": summary}
    
    # --- FOLLOW-UP EMAIL ---
    def generate_follow_up_email(self, agenda: dict, follow_ups: pd.DataFrame) -> dict:
        to = "max@distributor.de, priya@zoho.com"
        subject = f"Follow-up & Action Items: {agenda['meeting_title']}"
        
        body = "Hi Team,\n\nGreat discussion today. Here’s a summary of what we decided and the action items:\n\nKey Decisions:\n"
        # Decisions reflecting the new agenda topics
        body += "- We will initiate a recovery plan to address the Product X sales decline.\n"
        body += "- We have prioritized immediate outreach to NewCorp Inc. to understand their zero sales activity.\n\nAction Items (Open Follow-Ups):\n"
        
        for index, row in follow_ups[follow_ups['status'] == 'pending'].iterrows():
            body += f"- [ ] {row['task']} (Owner: {row['owner']}, Due: {row['due_date']})\n"
        body += "\nBest regards,\nAI Meeting Buddy"
        
        return {"to": to, "subject": subject, "body": body}


# --- Flask App Setup ---
app = Flask(__name__)
CORS(app) 
ai_buddy = Solution()

# --- Load Data on Start ---
try:
    with open('calendar_slots.json', 'r') as f:
        calendars = json.load(f)
    with open('past_meetings.json', 'r') as f:
        past_meetings = json.load(f)
    sales_df = pd.read_csv('sales_records.csv')
    follow_ups_df = pd.read_csv('follow_ups.csv')
except FileNotFoundError as e:
    print(f"Error: Missing data file. Please ensure {e.filename} is in the project directory.")
    # Exit is commented out for development convenience
    # exit() 

# --- API Endpoints ---
@app.route('/find_slot', methods=['POST'])
def find_slot():
    data = request.json
    meeting_type = data.get('meeting_type', 'Quick Sync')
    best_slot = ai_buddy.find_optimal_focus_slot(calendars, meeting_type)
    return jsonify(best_slot or {})

@app.route('/generate_agenda', methods=['GET'])
def generate_agenda():
    agenda = ai_buddy.generate_qbr_agenda(past_meetings, sales_df) 
    return jsonify(agenda)

@app.route('/get_initial_data', methods=['GET'])
def get_initial_data():
    follow_ups_safe_df = follow_ups_df.fillna('')
    follow_ups = follow_ups_safe_df.to_dict('records')
    transcript = past_meetings[0]['transcript'] 

    return jsonify({
        "follow_ups": follow_ups,
        "transcript": transcript
    })

# --- NEW ENDPOINT FOR FEATURE 2 ---
@app.route('/get_topic_trends', methods=['GET'])
def get_topic_trends():
    # Uses the new analysis function
    topic_trends = ai_buddy.analyze_topic_trends(past_meetings)
    return jsonify(topic_trends)
# -----------------------------------

@app.route('/generate_briefing', methods=['GET'])
def get_briefing():
    # Placeholder/Stub
    briefing = {
        "Priya (IN)": ["Priya's goal: Achieve quantifiable commitments.", "Priya's key data: Max's completion score is X."],
        "Max (DE)": ["Max's goal: Strengthen relationship and secure asset timeline.", "Max's key data: Sales decline needs immediate attention."],
    }
    return jsonify(briefing)

@app.route('/draft_email', methods=['GET'])
def draft_email():
    agenda = ai_buddy.generate_qbr_agenda(past_meetings, sales_df) 
    email = ai_buddy.generate_follow_up_email(agenda, follow_ups_df)
    return jsonify(email)

@app.route('/get_interception_tip', methods=['POST'])
def get_interception_tip():
    data = request.json
    speaker = data.get('speaker', 'Max (DE)')
    topic = data.get('topic', 'delivery timeline risk')
    tip = ai_buddy.generate_interception_tip(past_meetings[0], speaker, topic)
    return jsonify(tip)

@app.route('/get_partnership_scorecard', methods=['GET'])
def get_partnership_scorecard():
    scorecard = ai_buddy.analyze_partnership_trends(follow_ups_df)
    return jsonify(scorecard)

# --- RAG CHAT ENDPOINT (Using TinyLlama) ---
@app.route('/rag_chat', methods=['POST'])
def rag_chat():
    user_query = request.json.get('query')
    if not user_query:
        return jsonify({"response": "Please provide a query.", "source": "N/A"}), 400

    # 1. RETRIEVAL 
    retrieved_context = ai_buddy.find_relevant_snippet(user_query, past_meetings)
    
    # 2. AUGMENTATION & GENERATION (Using Ollama LLM)
    prompt = f"You are a helpful AI assistant summarizing past meeting data. Based ONLY on the CONTEXT provided, answer the user's question clearly and concisely.\n\nCONTEXT: {retrieved_context}\n\nUSER QUESTION: {user_query}"
    
    # Ollama API Payload
    payload = {
        "model": "tinyllama",
        "prompt": prompt,
        "stream": False 
    }
    
    try:
        # Send the request to your local Ollama instance
        ollama_response = requests.post("http://localhost:11434/api/generate", json=payload, timeout=90)
        ollama_response.raise_for_status() 
        
        llm_data = ollama_response.json()
        final_response = llm_data['response'].strip()
        
        return jsonify({"response": final_response, "source": retrieved_context})

    except requests.exceptions.ConnectionError:
        return jsonify({
            "response": "ERROR: Could not connect to Ollama. Please ensure your Ollama server is running locally on port 11434.",
            "source": retrieved_context
        }), 503
    except Exception as e:
        return jsonify({
            "response": f"An error occurred during LLM generation. Details: {e}",
            "source": retrieved_context
        }), 500

if __name__ == '__main__':
    # REMOVED: AttributeError: module 'pytz' has no attribute 'init_resources'
    app.run(debug=True, port=5001)