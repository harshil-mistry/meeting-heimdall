import os
import json
import uuid
import mimetypes
import threading
from datetime import datetime
from flask import Flask, render_template, request, jsonify, send_from_directory, abort

# Import our audio processor with fallback
try:
    from audio_processor import process_meeting_audio
    AUDIO_PROCESSING_AVAILABLE = True
    print("✓ Audio processing module loaded successfully")
except ImportError as e:
    print(f"⚠️  Audio processing not available: {e}")
    print("   The app will run but audio processing will show demo data.")
    print("   Run 'python setup_audio.py' to install required packages.")
    AUDIO_PROCESSING_AVAILABLE = False
    
    # Create a mock function for when audio processing is not available
    def process_meeting_audio(meeting_id, audio_file_path):
        from datetime import datetime
        import os
        return {
            'segments': [],
            'speakers': {'SPEAKER_DEMO': {'speaking_time': '1.0 minutes', 'segments_count': 1}},
            'emotions': {'neutral': 100.0},
            'transcript': 'Demo mode: Audio processing libraries not installed.',
            'summary': {'total_speakers': 1, 'total_segments': 1, 'total_duration': 60},
            'processing_metadata': {
                'demo_mode': True,
                'note': 'Install audio processing dependencies for real analysis'
            }
        }

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MEETINGS_DIR = os.path.join(BASE_DIR, "meetings")
MEETINGS_DB = os.path.join(BASE_DIR, "meetings.json")

os.makedirs(MEETINGS_DIR, exist_ok=True)

def load_meetings():
    """Load meetings from JSON file"""
    if os.path.exists(MEETINGS_DB):
        with open(MEETINGS_DB, 'r') as f:
            return json.load(f)
    return {}

def save_meetings(meetings):
    """Save meetings to JSON file"""
    with open(MEETINGS_DB, 'w') as f:
        json.dump(meetings, f, indent=2)

def load_analysis_file(meeting_id):
    """Load analysis data from JSON file if it exists"""
    try:
        meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
        analysis_file = os.path.join(meeting_dir, f"{meeting_id}_analysis.json")
        
        if os.path.exists(analysis_file):
            with open(analysis_file, 'r') as f:
                return json.load(f)
    except Exception as e:
        print(f"Error loading analysis file for meeting {meeting_id}: {e}")
    
    return None

def process_meeting_in_background(meeting_id, audio_file_path):
    """
    Background function to process meeting audio
    Updates the meeting status and insights when complete
    """
    try:
        print(f"Starting background processing for meeting {meeting_id}")
        
        # Update status to processing
        meetings = load_meetings()
        print("Meetings loaded", meetings)
        if meeting_id in meetings:
            meetings[meeting_id]["processing_status"] = "processing"
            save_meetings(meetings)
        
        # Process the audio file
        results = process_meeting_audio(meeting_id, audio_file_path)
        
        # Extract insights for the frontend
        insights = {
            "speakers": results.get("speakers", {}),
            "emotions": results.get("emotions", {}),
            "segments": results.get("segments", []),  # Add detailed segments with speaker/text/emotion/timestamps
            "keyphrases": results.get("keyphrases", []),  # Add extracted keyphrases
            "keyphrase_count": results.get("keyphrase_count", 0),  # Add keyphrase count
            "transcript": results.get("transcript", ""),  # Include full transcript
            "transcript_preview": results.get("transcript", "")[:500] + "..." if len(results.get("transcript", "")) > 500 else results.get("transcript", ""),
            "summary": results.get("summary", {}),
            "processing_metadata": results.get("processing_metadata", {})
        }
        
        # Update meeting with results
        meetings = load_meetings()
        if meeting_id in meetings:
            meetings[meeting_id]["processing_status"] = "completed"
            meetings[meeting_id]["insights"] = insights
            save_meetings(meetings)
            
        print(f"Background processing completed for meeting {meeting_id}")
        
    except Exception as e:
        print(f"Error in background processing for meeting {meeting_id}: {e}")
        
        # Update status to error
        meetings = load_meetings()
        if meeting_id in meetings:
            meetings[meeting_id]["processing_status"] = "error"
            meetings[meeting_id]["insights"] = {
                "error": str(e),
                "processed_at": datetime.now().isoformat()
            }
            save_meetings(meetings)


def create_app() -> Flask:
    app = Flask(__name__, static_folder="static", template_folder="templates")
    app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024  # 50 MB

    @app.route("/")
    def index():
        return render_template("index.html")

    # Meeting Management Routes
    @app.route("/api/meetings", methods=["GET"])
    def list_meetings():
        meetings = load_meetings()
        meeting_list = []
        for meeting_id, meeting_data in meetings.items():
            meeting_list.append({
                "id": meeting_id,
                "name": meeting_data["name"],
                "description": meeting_data["description"],
                "created_at": meeting_data["created_at"],
                "recording": meeting_data.get("recording"),
                "processing_status": meeting_data.get("processing_status", "none"),
                "has_insights": bool(meeting_data.get("insights"))
            })
        # Sort by created date, newest first
        meeting_list.sort(key=lambda x: x["created_at"], reverse=True)
        return jsonify(meeting_list)

    @app.route("/api/meetings", methods=["POST"])
    def create_meeting():
        data = request.get_json()
        if not data or not data.get("name"):
            return jsonify({"error": "Meeting name is required"}), 400
            
        meeting_id = str(uuid.uuid4())
        
        # Create meeting folder
        meeting_folder = os.path.join(MEETINGS_DIR, meeting_id)
        os.makedirs(meeting_folder, exist_ok=True)
        
        # Create meeting data with new single-recording structure
        meeting_data = {
            "name": data["name"],
            "description": data.get("description", ""),
            "created_at": datetime.utcnow().isoformat(),
            "recording": None,  # Single recording per meeting
            "processing_status": "none",  # none, uploading, processing, completed, error
            "insights": {}  # Will contain processed results
        }
        
        # Load existing meetings and add new one
        meetings = load_meetings()
        meetings[meeting_id] = meeting_data
        save_meetings(meetings)
        
        return jsonify({
            "id": meeting_id,
            "name": meeting_data["name"],
            "description": meeting_data["description"],
            "created_at": meeting_data["created_at"],
            "recording": meeting_data["recording"],
            "processing_status": meeting_data["processing_status"]
        }), 201

    @app.route("/api/meetings/<meeting_id>", methods=["GET"])
    def get_meeting(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        meeting_data = meetings[meeting_id]
        response_data = {
            "id": meeting_id,
            "name": meeting_data["name"],
            "description": meeting_data["description"],
            "created_at": meeting_data["created_at"],
            "recording": meeting_data.get("recording"),
            "processing_status": meeting_data.get("processing_status", "none"),
            "insights": meeting_data.get("insights", {}),
            "has_recording": bool(meeting_data.get("recording"))
        }
        
        # Add URL to recording if it exists
        if response_data["recording"]:
            response_data["recording"]["url"] = f"/api/meetings/{meeting_id}/recording/{response_data['recording']['filename']}"
            
        return jsonify(response_data)

    @app.route("/api/meetings/<meeting_id>", methods=["DELETE"])
    def delete_meeting(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        # Delete meeting directory and all recordings
        meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
        if os.path.exists(meeting_dir):
            import shutil
            shutil.rmtree(meeting_dir)
            
        # Remove from database
        del meetings[meeting_id]
        save_meetings(meetings)
        
        return jsonify({"message": "Meeting deleted successfully"})

    # Recording Routes (within meetings)
    @app.route("/api/meetings/<meeting_id>/upload", methods=["POST"])
    def upload_recording(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        # Check if meeting already has a recording
        if meetings[meeting_id].get("recording"):
            return jsonify({"error": "Meeting already has a recording. Delete the existing recording first."}), 400
            
        if "audio" not in request.files:
            return jsonify({"error": "Missing 'audio' file field"}), 400

        file = request.files["audio"]
        if file.filename == "":
            return jsonify({"error": "Empty filename"}), 400

        # Generate filename
        filename = file.filename
        name, ext = os.path.splitext(filename)
        if not ext:
            guessed_ext = mimetypes.guess_extension(file.mimetype or "audio/webm") or ".webm"
            ext = guessed_ext

        timestamp = datetime.utcnow().strftime("%Y%m%d-%H%M%S-%f")
        safe_name = f"meeting-recording{ext}"

        # Save to meeting directory
        meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
        save_path = os.path.join(meeting_dir, safe_name)
        file.save(save_path)

        # Update meeting record with single recording
        recording_data = {
            "filename": safe_name,
            "original_name": filename,
            "uploaded_at": datetime.utcnow().isoformat(),
            "size": os.path.getsize(save_path)
        }
        
        meetings[meeting_id]["recording"] = recording_data
        meetings[meeting_id]["processing_status"] = "uploaded"
        save_meetings(meetings)

        # TODO: Trigger background processing here
        # process_meeting_audio.delay(meeting_id)

        return jsonify({
            "message": "Recording uploaded successfully",
            "filename": safe_name,
            "meeting_id": meeting_id,
            "processing_status": "uploaded"
        }), 201

    @app.route("/api/meetings/<meeting_id>/recording", methods=["GET"])
    def get_meeting_recording(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        recording = meetings[meeting_id].get("recording")
        if not recording:
            return jsonify({"recording": None, "processing_status": meetings[meeting_id].get("processing_status", "none")})
        
        # Add URL and return recording data
        recording_with_url = recording.copy()
        recording_with_url["url"] = f"/api/meetings/{meeting_id}/recording/{recording['filename']}"
        
        insights = meetings[meeting_id].get("insights", {})
        
        # Load detailed analysis from file if available and not already in insights
        if meetings[meeting_id].get("processing_status") == "completed" and not insights.get("segments"):
            analysis_data = load_analysis_file(meeting_id)
            if analysis_data:
                insights = {
                    "speakers": analysis_data.get("speakers", {}),
                    "emotions": analysis_data.get("emotions", {}),
                    "segments": analysis_data.get("segments", []),
                    "keyphrases": analysis_data.get("keyphrases", []),
                    "keyphrase_count": analysis_data.get("keyphrase_count", 0),
                    "transcript": analysis_data.get("transcript", ""),
                    "transcript_preview": analysis_data.get("transcript", "")[:500] + "..." if len(analysis_data.get("transcript", "")) > 500 else analysis_data.get("transcript", ""),
                    "summary": analysis_data.get("summary", {}),
                    "processing_metadata": analysis_data.get("processing_metadata", {})
                }
                
                # Save updated insights to meetings database
                meetings[meeting_id]["insights"] = insights
                save_meetings(meetings)
            
        return jsonify({
            "recording": recording_with_url, 
            "processing_status": meetings[meeting_id].get("processing_status", "none"),
            "insights": insights
        })

    @app.route("/api/meetings/<meeting_id>/recording/<filename>", methods=["GET"])
    def serve_recording(meeting_id, filename):
        meetings = load_meetings()
        if meeting_id not in meetings:
            abort(404)
            
        # Security check
        if ".." in filename or filename.startswith("/"):
            abort(400)
            
        meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
        return send_from_directory(meeting_dir, filename, as_attachment=False)

    @app.route("/api/meetings/<meeting_id>/recording", methods=["DELETE"])
    def delete_meeting_recording(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        recording = meetings[meeting_id].get("recording")
        if not recording:
            return jsonify({"error": "No recording found"}), 404
            
        meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
        file_path = os.path.join(meeting_dir, recording["filename"])
        
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except OSError as e:
                return jsonify({"error": str(e)}), 500
        
        # Remove from meeting record and reset processing status
        meetings[meeting_id]["recording"] = None
        meetings[meeting_id]["processing_status"] = "none"
        meetings[meeting_id]["insights"] = {}
        save_meetings(meetings)
        
        return jsonify({"message": "Recording deleted successfully"})

    # New endpoint for getting insights
    @app.route("/api/meetings/<meeting_id>/insights", methods=["GET"])
    def get_meeting_insights(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        meeting_data = meetings[meeting_id]
        insights = meeting_data.get("insights", {})
        
        # Load detailed analysis from file if available and not already in insights
        if meeting_data.get("processing_status") == "completed" and not insights.get("segments"):
            analysis_data = load_analysis_file(meeting_id)
            print(analysis_data)
            if analysis_data:
                # Merge analysis data into insights
                insights = {
                    "speakers": analysis_data.get("speakers", {}),
                    "emotions": analysis_data.get("emotions", {}),
                    "segments": analysis_data.get("segments", []),
                    "keyphrases": analysis_data.get("keyphrases", []),
                    "keyphrase_count": analysis_data.get("keyphrase_count", 0),
                    "transcript": analysis_data.get("transcript", ""),
                    "transcript_preview": analysis_data.get("transcript", "")[:500] + "..." if len(analysis_data.get("transcript", "")) > 500 else analysis_data.get("transcript", ""),
                    "summary": analysis_data.get("summary", {}),
                    "meeting_summary": analysis_data.get("meeting_summary", ""),
                    "summary_metrics": analysis_data.get("summary_metrics", {}),
                    "processing_metadata": analysis_data.get("processing_metadata", {})
                }
                
                # Save updated insights to meetings database
                meetings[meeting_id]["insights"] = insights
                save_meetings(meetings)
        
        return jsonify({
            "processing_status": meeting_data.get("processing_status", "none"),
            "insights": insights,
            "recording": meeting_data.get("recording")
        })

    # New endpoint for updating processing status (for background processing)
    @app.route("/api/meetings/<meeting_id>/processing", methods=["POST"])
    def update_processing_status(meeting_id):
        meetings = load_meetings()
        if meeting_id not in meetings:
            return jsonify({"error": "Meeting not found"}), 404
            
        data = request.get_json()
        status = data.get("status")
        insights = data.get("insights", {})
        
        if status not in ["none", "uploaded", "processing", "completed", "error"]:
            return jsonify({"error": "Invalid status"}), 400
        
        # If status is "processing", trigger background processing
        if status == "processing":
            try:
                # Check if meeting has a recording
                recording = meetings[meeting_id].get("recording")
                if not recording:
                    return jsonify({"error": "No recording found for this meeting"}), 400
                
                # Get audio file path
                meeting_dir = os.path.join(MEETINGS_DIR, meeting_id)
                audio_file_path = os.path.join(meeting_dir, recording["filename"])
                
                if not os.path.exists(audio_file_path):
                    return jsonify({"error": "Audio file not found"}), 404
                
                # Check if audio processing is available
                if not AUDIO_PROCESSING_AVAILABLE:
                    print("Audio processing not available, using demo mode")
                
                # Start background processing in a separate thread
                processing_thread = threading.Thread(
                    target=process_meeting_in_background,
                    args=(meeting_id, audio_file_path)
                )
                processing_thread.daemon = True
                processing_thread.start()
                
                print(f"Started background processing for meeting {meeting_id}")
                
            except Exception as e:
                print(f"Error starting background process: {e}")
                return jsonify({"error": "Failed to start processing"}), 500
            
        meetings[meeting_id]["processing_status"] = status
        if insights:
            meetings[meeting_id]["insights"] = insights
        save_meetings(meetings)
        
        return jsonify({"message": "Status updated successfully"})

    return app


app = create_app()


if __name__ == "__main__":
    # For local dev
    app.run(host="0.0.0.0", port=5000, debug=True)


