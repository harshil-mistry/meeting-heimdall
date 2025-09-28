# Meeting Heimdall - Audio Processing & Management System

A Flask-based web application for recording and managing meeting audio with integrated AI-powered analysis including speaker diarization, emotion analysis, and transcription.

## Features

- **Meeting Management**: Create organized meeting spaces
- **Audio Recording**: Web-based recording interface with single recording per meeting
- **AI Processing**: Integrated audio analysis with speaker diarization, emotion detection, and transcription
- **Real-time Updates**: Live processing status and results visualization
- **Clean UI**: Responsive design with processing insights dashboard

## Quick Start

### 1. Basic Setup (Demo Mode)
```bash
cd meeting_H
python -m venv .venv
. .venv/Scripts/Activate.ps1
pip install -r requirements.txt
python app.py
```
Visit `http://localhost:5000` - The app will run with demo processing results.

### 2. Full Audio Processing Setup
```bash
# Install audio processing dependencies
python setup_audio.py

# Run with full AI capabilities
python app.py
```

## Requirements

### Basic Flask App
- Python 3.8+
- Flask 2.3+

### Audio Processing (Optional)
- PyTorch + CUDA (recommended)
- OpenAI Whisper
- pyannote.audio
- Transformers (HuggingFace)
- librosa, scipy, noisereduce

Install with: `python setup_audio.py`

## Architecture

### Backend (`app.py`)
- Flask web server
- Meeting and recording management
- Background processing integration
- API endpoints for frontend

### Audio Processor (`audio_processor.py`)
- **Speaker Diarization**: Who spoke when (pyannote.audio)
- **Speech Recognition**: What was said (Whisper)
- **Emotion Analysis**: How it was said (RoBERTa)
- **Audio Preprocessing**: Noise reduction, normalization

### Frontend
- Meeting dashboard with processing status
- Real-time audio recording
- AI insights visualization
- Processing progress indicators

## Workflow

1. **Create Meeting** → New meeting space created
2. **Record Audio** → Single audio file per meeting
3. **Process Audio** → Click to start AI analysis
4. **View Results** → Speaker insights, emotions, transcript

## API Endpoints

### Meeting Management
- `GET /api/meetings` - List meetings
- `POST /api/meetings` - Create meeting
- `DELETE /api/meetings/<id>` - Delete meeting

### Audio Processing
- `POST /api/meetings/<id>/upload` - Upload recording
- `POST /api/meetings/<id>/processing` - Start AI processing
- `GET /api/meetings/<id>/insights` - Get analysis results

## Processing Pipeline

When user clicks "Process Audio":

1. **Background Thread**: Non-blocking processing starts
2. **Audio Preprocessing**: Noise reduction, normalization
3. **Parallel Analysis**: 
   - Speaker diarization (who spoke)
   - Speech transcription (what was said)
   - Emotion analysis (sentiment detection)
4. **Result Integration**: Merge all analyses
5. **Frontend Updates**: Real-time status polling
6. **Insights Display**: Comprehensive results visualization

## File Structure

```
meeting_H/
├── app.py                 # Main Flask app
├── audio_processor.py     # AI processing module  
├── setup_audio.py        # Dependency installer
├── test_processor.py     # CLI testing tool
├── templates/index.html  # Frontend UI
├── static/js/app.js     # Frontend logic
├── meetings/            # Meeting storage
└── meetings.json        # Meeting metadata
```

## Testing

### Test Audio Processor
```bash
python test_processor.py path/to/audio.wav
```

### Test Components
```bash
# Test Flask app
python -c "import app; print('Flask ready')"

# Test audio processor
python -c "from audio_processor import process_meeting_audio; print('Audio processor ready')"
```

## Configuration

### Models Used
- **Whisper**: `base` (speech-to-text)
- **pyannote**: `speaker-diarization-3.1` (speaker detection)
- **RoBERTa**: `emotion-english-distilroberta-base` (emotion analysis)

### Hardware Optimization
- **CPU**: Basic functionality (slower)
- **GPU**: CUDA acceleration (faster)
- **Memory**: 8GB+ recommended

## Troubleshooting

### Common Issues

1. **Missing Dependencies**: Run `python setup_audio.py`
2. **CUDA Issues**: Install PyTorch with CUDA support
3. **pyannote Authentication**: May need HuggingFace token
4. **Memory Issues**: Use CPU mode or smaller models

### Demo Mode
Without audio libraries, the app shows:
- Mock processing results
- All UI functionality works
- Useful for development/testing

## Production Notes

- Use task queue (Celery) for scaling
- Implement proper logging and monitoring  
- Secure file uploads and API endpoints
- Consider cloud storage for audio files
- Add database backend for larger deployments

The system provides a complete meeting analysis workflow from recording to AI-powered insights, with graceful fallbacks for development environments.
