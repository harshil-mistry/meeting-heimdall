#!/usr/bin/env python3
"""
Background processing script for Meeting Heimdall
Processes audio recordings using the enhanced claude_heimdall.py script
"""

import os
import sys
import json
import subprocess
import argparse
from datetime import datetime
from pathlib import Path

# Add the current directory to Python path to import from claude_heimdall.py
BASE_DIR = Path(__file__).parent
sys.path.append(str(BASE_DIR))

def load_meetings():
    """Load meetings from JSON file"""
    meetings_file = BASE_DIR / "meetings.json"
    if meetings_file.exists():
        with open(meetings_file, 'r') as f:
            return json.load(f)
    return {}

def save_meetings(meetings):
    """Save meetings to JSON file"""
    meetings_file = BASE_DIR / "meetings.json"
    with open(meetings_file, 'w') as f:
        json.dump(meetings, f, indent=2)

def update_meeting_status(meeting_id, status, insights=None):
    """Update meeting processing status and insights"""
    meetings = load_meetings()
    if meeting_id in meetings:
        meetings[meeting_id]["processing_status"] = status
        if insights:
            meetings[meeting_id]["insights"] = insights
        save_meetings(meetings)
        print(f"Updated meeting {meeting_id} status to: {status}")

def process_meeting_audio(meeting_id):
    """Process audio file for a specific meeting"""
    meetings = load_meetings()
    
    if meeting_id not in meetings:
        print(f"Error: Meeting {meeting_id} not found")
        return False
    
    meeting_data = meetings[meeting_id]
    recording = meeting_data.get("recording")
    
    if not recording:
        print(f"Error: No recording found for meeting {meeting_id}")
        return False
    
    # Update status to processing
    update_meeting_status(meeting_id, "processing")
    
    # Get audio file path
    audio_file = BASE_DIR / "meetings" / meeting_id / recording["filename"]
    
    if not audio_file.exists():
        print(f"Error: Audio file not found: {audio_file}")
        update_meeting_status(meeting_id, "error")
        return False
    
    print(f"Processing audio file: {audio_file}")
    
    try:
        # Check if claude_heimdall.py exists
        heimdall_script = BASE_DIR / "claude_heimdall.py"
        if not heimdall_script.exists():
            print(f"Error: claude_heimdall.py not found at {heimdall_script}")
            update_meeting_status(meeting_id, "error")
            return False
        
        # Run the enhanced Heimdall script
        print("Starting audio analysis with claude_heimdall.py...")
        result = subprocess.run([
            sys.executable, str(heimdall_script), str(audio_file)
        ], capture_output=True, text=True, timeout=1800)  # 30 minute timeout
        
        if result.returncode != 0:
            print(f"Error running claude_heimdall.py: {result.stderr}")
            update_meeting_status(meeting_id, "error")
            return False
        
        # Parse the results
        insights = parse_heimdall_results(audio_file, result.stdout)
        
        # Update meeting with insights
        update_meeting_status(meeting_id, "completed", insights)
        print(f"Successfully processed meeting {meeting_id}")
        return True
        
    except subprocess.TimeoutExpired:
        print("Error: Processing timed out after 30 minutes")
        update_meeting_status(meeting_id, "error")
        return False
    except Exception as e:
        print(f"Error during processing: {e}")
        update_meeting_status(meeting_id, "error")
        return False

def parse_heimdall_results(audio_file, stdout_output):
    """Parse the results from claude_heimdall.py output"""
    insights = {
        "processed_at": datetime.now().isoformat(),
        "speakers": {},
        "emotions": {},
        "transcript_preview": "",
        "summary": ""
    }
    
    try:
        # Look for JSON output files that might be created by claude_heimdall.py
        audio_path = Path(audio_file)
        base_name = audio_path.stem
        
        # Check for transcript file
        transcript_file = audio_path.parent / f"{base_name}_transcript.json"
        if transcript_file.exists():
            with open(transcript_file, 'r') as f:
                transcript_data = json.load(f)
                
            # Extract speaker information
            speakers = {}
            emotions_count = {}
            transcript_text = ""
            
            for segment in transcript_data.get("segments", []):
                speaker = segment.get("speaker", "Unknown")
                if speaker not in speakers:
                    speakers[speaker] = {
                        "speaking_time": 0,
                        "segments": 0
                    }
                
                # Calculate speaking time
                start_time = segment.get("start", 0)
                end_time = segment.get("end", 0)
                duration = end_time - start_time
                speakers[speaker]["speaking_time"] += duration
                speakers[speaker]["segments"] += 1
                
                # Collect emotions
                emotion = segment.get("emotion", "neutral")
                emotions_count[emotion] = emotions_count.get(emotion, 0) + 1
                
                # Build transcript
                text = segment.get("text", "").strip()
                if text:
                    transcript_text += f"[{speaker}] {text} "
            
            # Format speakers with speaking time
            for speaker, data in speakers.items():
                speaking_minutes = data["speaking_time"] / 60
                speakers[speaker]["speaking_time"] = f"{speaking_minutes:.1f} minutes"
            
            # Calculate emotion percentages
            total_segments = sum(emotions_count.values())
            if total_segments > 0:
                emotions_percent = {
                    emotion: round((count / total_segments) * 100, 1)
                    for emotion, count in emotions_count.items()
                }
            else:
                emotions_percent = {}
            
            insights["speakers"] = speakers
            insights["emotions"] = emotions_percent
            insights["transcript_preview"] = transcript_text[:500] + "..." if len(transcript_text) > 500 else transcript_text
            insights["summary"] = f"Meeting with {len(speakers)} speakers, {total_segments} segments analyzed"
            
        else:
            # Fallback: parse from stdout if available
            insights["summary"] = "Audio processed successfully"
            insights["transcript_preview"] = "Processing completed. Full results available in output files."
            
    except Exception as e:
        print(f"Warning: Could not parse results fully: {e}")
        insights["summary"] = "Processing completed with partial results"
    
    return insights

def main():
    parser = argparse.ArgumentParser(description="Process meeting audio recordings")
    parser.add_argument("meeting_id", help="Meeting ID to process")
    parser.add_argument("--verbose", "-v", action="store_true", help="Verbose output")
    
    args = parser.parse_args()
    
    if args.verbose:
        print(f"Processing meeting: {args.meeting_id}")
    
    success = process_meeting_audio(args.meeting_id)
    
    if success:
        print("Processing completed successfully")
        sys.exit(0)
    else:
        print("Processing failed")
        sys.exit(1)

if __name__ == "__main__":
    main()