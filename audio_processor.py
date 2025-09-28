"""
Audio Processing Module for Meeting Heimdall Flask App
Handles speaker diarization, emotion analysis, and transcription for recorded meeting files
"""

import os
import json
import time
import logging
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Tuple, Optional

# Try to import audio processing libraries with fallbacks
try:
    import librosa
    import numpy as np
    import torch
    import whisper
    from transformers import (
        pipeline, 
        TokenClassificationPipeline,
        AutoModelForTokenClassification,
        AutoTokenizer
    )
    from transformers.pipelines import AggregationStrategy
    from pyannote.audio import Pipeline
    from scipy import signal
    from scipy.io import wavfile
    import noisereduce as nr
    from concurrent.futures import ThreadPoolExecutor, as_completed
    import gc
    AUDIO_LIBS_AVAILABLE = True
except ImportError as e:
    print(f"Warning: Audio processing libraries not fully available: {e}")
    AUDIO_LIBS_AVAILABLE = False
    # Create dummy numpy for type hints when libraries not available
    if 'numpy' not in globals():
        class DummyNumpy:
            ndarray = object
        np = DummyNumpy()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Define keyphrase extraction pipeline class
if AUDIO_LIBS_AVAILABLE:
    class KeyphraseExtractionPipeline(TokenClassificationPipeline):
        """Custom pipeline for keyphrase extraction using distilbert-inspec model"""
        
        def __init__(self, model, *args, **kwargs):
            super().__init__(
                model=AutoModelForTokenClassification.from_pretrained(model),
                tokenizer=AutoTokenizer.from_pretrained(model),
                *args,
                **kwargs
            )

        def postprocess(self, all_outputs):
            results = super().postprocess(
                all_outputs=all_outputs,
                aggregation_strategy=AggregationStrategy.FIRST,
            )
            return np.unique([result.get("word").strip() for result in results])
else:
    # Dummy class when libraries are not available
    class KeyphraseExtractionPipeline:
        def __init__(self, *args, **kwargs):
            pass
        
        def __call__(self, text):
            return []

class MeetingAudioProcessor:
    """Main class for processing meeting audio files"""
    
    def __init__(self):
        if not AUDIO_LIBS_AVAILABLE:
            raise ImportError("Audio processing libraries are not available")
            
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        logger.info(f"Using device: {self.device}")
        
        # Initialize models (lazy loading for better startup time)
        self.whisper_model = None
        self.diarization_pipeline = None
        self.emotion_pipeline = None
        self.keyphrase_extractor = None
        self.summarization_pipeline = None
        
    def _load_models(self):
        """Load all required models"""
        try:
            logger.info("Loading Whisper model...")
            self.whisper_model = whisper.load_model("base")
            
            logger.info("Loading diarization pipeline...")
            # Use your Hugging Face token if needed
            self.diarization_pipeline = Pipeline.from_pretrained(
                "pyannote/speaker-diarization-3.1",
                use_auth_token=None  # Add your token here if needed
            )
            if self.device == "cuda":
                self.diarization_pipeline.to(torch.device("cuda"))
                
            logger.info("Loading emotion analysis pipeline...")
            self.emotion_pipeline = pipeline(
                "text-classification",
                model="j-hartmann/emotion-english-distilroberta-base",
                device=0 if self.device == "cuda" else -1
            )
            
            logger.info("Loading keyphrase extraction pipeline...")
            self.keyphrase_extractor = KeyphraseExtractionPipeline(
                model="ml6team/keyphrase-extraction-distilbert-inspec"
            )
            
            logger.info("Loading summarization pipeline...")
            self.summarization_pipeline = pipeline(
                "summarization",
                model="facebook/bart-large-cnn",
                device=0 if self.device == "cuda" else -1,
                torch_dtype=torch.float16 if self.device == "cuda" else torch.float32
            )
            
            logger.info("All models loaded successfully!")
            
        except Exception as e:
            logger.error(f"Error loading models: {e}")
            raise
    
    def preprocess_audio(self, audio_path: str) -> Tuple[np.ndarray, int]:
        """
        Preprocess audio file - noise reduction, normalization
        Returns: (processed_audio, sample_rate)
        """
        try:
            logger.info("Preprocessing audio...")
            
            # Load audio
            audio_data, sample_rate = librosa.load(audio_path, sr=None)
            
            # Noise reduction
            logger.info("Applying noise reduction...")
            audio_data = nr.reduce_noise(y=audio_data, sr=sample_rate, prop_decrease=0.8)
            
            # Normalize audio
            audio_data = librosa.util.normalize(audio_data)
            
            # Apply bandpass filter (300Hz - 3400Hz for speech)
            nyquist = sample_rate // 2
            low_freq = 300 / nyquist
            high_freq = 3400 / nyquist
            
            if high_freq < 1.0:  # Only apply if frequency is within Nyquist limit
                b, a = signal.butter(4, [low_freq, high_freq], btype='band')
                audio_data = signal.filtfilt(b, a, audio_data)
            
            logger.info("Audio preprocessing completed")
            return audio_data, sample_rate
            
        except Exception as e:
            logger.error(f"Error in audio preprocessing: {e}")
            raise
    
    def perform_diarization(self, audio_path: str) -> Dict:
        """
        Perform speaker diarization on the audio file
        Returns: Dictionary with speaker segments
        """
        try:
            logger.info("Starting speaker diarization...")
            
            if not self.diarization_pipeline:
                self._load_models()
            
            # Run diarization
            diarization = self.diarization_pipeline(audio_path)
            
            # Process results
            speakers_data = {}
            segments = []
            
            for turn, _, speaker in diarization.itertracks(yield_label=True):
                segment_data = {
                    'start': float(turn.start),
                    'end': float(turn.end),
                    'speaker': speaker,
                    'duration': float(turn.end - turn.start)
                }
                segments.append(segment_data)
                
                # Aggregate speaker statistics
                if speaker not in speakers_data:
                    speakers_data[speaker] = {
                        'total_time': 0,
                        'segments_count': 0
                    }
                
                speakers_data[speaker]['total_time'] += segment_data['duration']
                speakers_data[speaker]['segments_count'] += 1
            
            logger.info(f"Diarization completed. Found {len(speakers_data)} speakers")
            
            return {
                'speakers': speakers_data,
                'segments': segments,
                'num_speakers': len(speakers_data)
            }
            
        except Exception as e:
            logger.error(f"Error in speaker diarization: {e}")
            raise
    
    def transcribe_audio(self, audio_path: str) -> Dict:
        """
        Transcribe audio using Whisper
        Returns: Dictionary with transcription results
        """
        try:
            logger.info("Starting audio transcription...")
            
            if not self.whisper_model:
                self._load_models()
            
            # Transcribe with Whisper
            result = self.whisper_model.transcribe(
                audio_path,
                task="transcribe",
                language="en"
            )
            
            # Process segments
            segments = []
            full_text = ""
            
            for segment in result.get("segments", []):
                segment_data = {
                    'start': segment['start'],
                    'end': segment['end'],
                    'text': segment['text'].strip(),
                    'confidence': segment.get('avg_logprob', 0)
                }
                segments.append(segment_data)
                full_text += segment['text'] + " "
            
            logger.info("Transcription completed")
            
            return {
                'full_text': full_text.strip(),
                'segments': segments,
                'language': result.get('language', 'en')
            }
            
        except Exception as e:
            logger.error(f"Error in transcription: {e}")
            raise
    
    def analyze_emotions(self, text_segments: List[str]) -> Dict:
        """
        Analyze emotions in text segments
        Returns: Dictionary with emotion analysis results
        """
        try:
            logger.info("Starting emotion analysis...")
            
            if not self.emotion_pipeline:
                self._load_models()
            
            if not text_segments:
                return {'emotions': {}, 'segment_emotions': []}
            
            # Batch process emotions
            batch_size = 50
            all_emotions = []
            segment_emotions = []
            
            for i in range(0, len(text_segments), batch_size):
                batch = text_segments[i:i + batch_size]
                
                try:
                    batch_results = self.emotion_pipeline(batch)
                    for result in batch_results:
                        emotion = result['label'].lower()
                        confidence = result['score']
                        
                        all_emotions.append(emotion)
                        segment_emotions.append({
                            'emotion': emotion,
                            'confidence': confidence
                        })
                        
                except Exception as e:
                    logger.warning(f"Error processing emotion batch: {e}")
                    # Add neutral emotions for failed segments
                    for _ in batch:
                        all_emotions.append('neutral')
                        segment_emotions.append({
                            'emotion': 'neutral',
                            'confidence': 0.5
                        })
            
            # Calculate emotion distribution
            emotion_counts = {}
            for emotion in all_emotions:
                emotion_counts[emotion] = emotion_counts.get(emotion, 0) + 1
            
            total_segments = len(all_emotions)
            emotion_percentages = {}
            if total_segments > 0:
                for emotion, count in emotion_counts.items():
                    emotion_percentages[emotion] = round((count / total_segments) * 100, 1)
            
            logger.info("Emotion analysis completed")
            
            return {
                'emotions': emotion_percentages,
                'segment_emotions': segment_emotions,
                'total_segments': total_segments
            }
            
        except Exception as e:
            logger.error(f"Error in emotion analysis: {e}")
            raise
    
    def extract_keyphrases(self, transcript: str) -> Dict:
        """
        Extract keyphrases from the full transcript
        Returns: Dictionary with keyphrase extraction results
        """
        try:
            logger.info("Starting keyphrase extraction...")
            
            if not self.keyphrase_extractor:
                self._load_models()
            
            if not transcript or not transcript.strip():
                return {
                    'keyphrases': [],
                    'keyphrase_count': 0,
                    'extraction_method': 'ml6team/keyphrase-extraction-distilbert-inspec'
                }
            
            # Clean and prepare text for extraction
            cleaned_text = transcript.replace("\n", " ").strip()
            
            # Extract keyphrases using the pipeline
            keyphrases = self.keyphrase_extractor(cleaned_text)
            
            # Convert numpy array to list if needed
            if hasattr(keyphrases, 'tolist'):
                keyphrases = keyphrases.tolist()
            
            # Sort keyphrases by length (longer phrases first) for better relevance
            keyphrases_sorted = sorted(keyphrases, key=len, reverse=True)
            
            logger.info(f"Keyphrase extraction completed. Found {len(keyphrases_sorted)} keyphrases")
            
            return {
                'keyphrases': keyphrases_sorted,
                'keyphrase_count': len(keyphrases_sorted),
                'extraction_method': 'ml6team/keyphrase-extraction-distilbert-inspec',
                'model_info': {
                    'domain': 'scientific_papers',
                    'language': 'english',
                    'note': 'Optimized for scientific/technical content'
                }
            }
            
        except Exception as e:
            logger.error(f"Error in keyphrase extraction: {e}")
            # Return empty results instead of crashing
            return {
                'keyphrases': [],
                'keyphrase_count': 0,
                'extraction_method': 'ml6team/keyphrase-extraction-distilbert-inspec',
                'error': str(e)
            }

    def generate_summary(self, transcript: str) -> Dict:
        """
        Generate a summary of the meeting transcript using BART-large-CNN
        Returns: Dictionary with summary results
        """
        try:
            logger.info("Starting meeting summary generation...")
            
            if not self.summarization_pipeline:
                self._load_models()
            
            if not transcript or not transcript.strip():
                return {
                    'summary': '',
                    'summary_length': 0,
                    'original_length': 0,
                    'compression_ratio': 0.0,
                    'summarization_method': 'facebook/bart-large-cnn'
                }
            
            # Clean and prepare text for summarization
            cleaned_text = transcript.replace("\n", " ").strip()
            original_length = len(cleaned_text.split())
            
            # BART-large-CNN has a token limit, so we need to handle long texts
            max_chunk_length = 1000  # Conservative token limit
            chunks = []
            
            # Split text into chunks if it's too long
            words = cleaned_text.split()
            if len(words) <= max_chunk_length:
                chunks = [cleaned_text]
            else:
                # Split into overlapping chunks to maintain context
                for i in range(0, len(words), max_chunk_length - 100):  # 100-word overlap
                    chunk_words = words[i:i + max_chunk_length]
                    chunks.append(' '.join(chunk_words))
            
            # Generate summaries for each chunk
            chunk_summaries = []
            for i, chunk in enumerate(chunks):
                logger.info(f"Summarizing chunk {i+1}/{len(chunks)} ({len(chunk.split())} words)")
                
                try:
                    # Calculate appropriate summary length (20-25% of original)
                    chunk_word_count = len(chunk.split())
                    max_length = min(150, max(50, int(chunk_word_count * 0.25)))
                    min_length = max(20, int(chunk_word_count * 0.15))
                    
                    summary_result = self.summarization_pipeline(
                        chunk,
                        max_length=max_length,
                        min_length=min_length,
                        do_sample=False,
                        truncation=True
                    )
                    
                    if summary_result and len(summary_result) > 0:
                        chunk_summaries.append(summary_result[0]['summary_text'])
                    
                except Exception as chunk_error:
                    logger.warning(f"Error summarizing chunk {i+1}: {chunk_error}")
                    continue
            
            # Combine chunk summaries
            if not chunk_summaries:
                final_summary = "Unable to generate summary due to processing errors."
            elif len(chunk_summaries) == 1:
                final_summary = chunk_summaries[0]
            else:
                # If multiple chunks, create a final summary from chunk summaries
                combined_summaries = ' '.join(chunk_summaries)
                if len(combined_summaries.split()) > 200:
                    try:
                        final_summary_result = self.summarization_pipeline(
                            combined_summaries,
                            max_length=200,
                            min_length=50,
                            do_sample=False,
                            truncation=True
                        )
                        final_summary = final_summary_result[0]['summary_text']
                    except Exception:
                        # Fallback: just use the first few sentences from combined summaries
                        sentences = combined_summaries.split('.')
                        final_summary = '. '.join(sentences[:3]) + '.'
                else:
                    final_summary = combined_summaries
            
            # Calculate metrics
            summary_length = len(final_summary.split())
            compression_ratio = round(summary_length / max(original_length, 1), 3)
            
            logger.info(f"Summary generation completed. Original: {original_length} words, Summary: {summary_length} words")
            
            return {
                'summary': final_summary,
                'summary_length': summary_length,
                'original_length': original_length,
                'compression_ratio': compression_ratio,
                'summarization_method': 'facebook/bart-large-cnn',
                'chunks_processed': len(chunks),
                'model_info': {
                    'model': 'BART-large-CNN',
                    'purpose': 'Abstractive summarization',
                    'language': 'english',
                    'domain': 'news/general'
                }
            }
            
        except Exception as e:
            logger.error(f"Error in summary generation: {e}")
            # Return empty results instead of crashing
            return {
                'summary': f"Error generating summary: {str(e)}",
                'summary_length': 0,
                'original_length': len(transcript.split()) if transcript else 0,
                'compression_ratio': 0.0,
                'summarization_method': 'facebook/bart-large-cnn',
                'error': str(e)
            }
    
    def merge_results(self, diarization_data: Dict, transcription_data: Dict, emotion_data: Dict, keyphrase_data: Dict, summary_data: Dict) -> Dict:
        """
        Merge diarization, transcription, emotion analysis, keyphrase extraction, and summarization results
        Returns: Combined analysis results
        """
        try:
            logger.info("Merging analysis results...")
            
            diarization_segments = diarization_data.get('segments', [])
            transcription_segments = transcription_data.get('segments', [])
            emotion_segments = emotion_data.get('segment_emotions', [])
            
            # Merge segments by time overlap
            merged_segments = []
            
            for i, trans_seg in enumerate(transcription_segments):
                trans_start = trans_seg['start']
                trans_end = trans_seg['end']
                trans_text = trans_seg['text']
                
                # Find overlapping diarization segment
                best_speaker = "SPEAKER_UNKNOWN"
                best_overlap = 0
                
                for diar_seg in diarization_segments:
                    diar_start = diar_seg['start']
                    diar_end = diar_seg['end']
                    
                    # Calculate overlap
                    overlap_start = max(trans_start, diar_start)
                    overlap_end = min(trans_end, diar_end)
                    overlap = max(0, overlap_end - overlap_start)
                    
                    if overlap > best_overlap:
                        best_overlap = overlap
                        best_speaker = diar_seg['speaker']
                
                # Get corresponding emotion
                emotion_info = emotion_segments[i] if i < len(emotion_segments) else {
                    'emotion': 'neutral',
                    'confidence': 0.5
                }
                
                merged_segment = {
                    'start': trans_start,
                    'end': trans_end,
                    'speaker': best_speaker,
                    'text': trans_text,
                    'emotion': emotion_info['emotion'],
                    'emotion_confidence': emotion_info['confidence']
                }
                merged_segments.append(merged_segment)
            
            # Update speaker statistics with speaking time
            speakers = diarization_data.get('speakers', {})
            for speaker_id, speaker_data in speakers.items():
                speaking_minutes = speaker_data['total_time'] / 60
                speakers[speaker_id]['speaking_time'] = f"{speaking_minutes:.1f} minutes"
            
            logger.info("Results merged successfully")
            
            return {
                'segments': merged_segments,
                'speakers': speakers,
                'emotions': emotion_data.get('emotions', {}),
                'keyphrases': keyphrase_data.get('keyphrases', []),
                'keyphrase_count': keyphrase_data.get('keyphrase_count', 0),
                'transcript': transcription_data.get('full_text', ''),
                'meeting_summary': summary_data.get('summary', ''),
                'summary_metrics': {
                    'summary_length': summary_data.get('summary_length', 0),
                    'original_length': summary_data.get('original_length', 0),
                    'compression_ratio': summary_data.get('compression_ratio', 0.0),
                    'chunks_processed': summary_data.get('chunks_processed', 1)
                },
                'summary': {
                    'total_speakers': len(speakers),
                    'total_segments': len(merged_segments),
                    'total_duration': sum(seg['end'] - seg['start'] for seg in merged_segments),
                    'total_keyphrases': keyphrase_data.get('keyphrase_count', 0),
                    'processed_at': datetime.now().isoformat()
                }
            }
            
        except Exception as e:
            logger.error(f"Error merging results: {e}")
            raise
    
    def process_meeting_file(self, audio_file_path: str, meeting_id: str) -> Dict:
        """
        Main method to process a meeting audio file
        Returns: Complete analysis results
        """
        try:
            start_time = time.time()
            logger.info(f"Starting processing for meeting {meeting_id}")
            logger.info(f"Audio file: {audio_file_path}")
            
            if not os.path.exists(audio_file_path):
                raise FileNotFoundError(f"Audio file not found: {audio_file_path}")
            
            # Load models if not already loaded
            if not all([self.whisper_model, self.diarization_pipeline, self.emotion_pipeline, self.keyphrase_extractor, self.summarization_pipeline]):
                self._load_models()
            
            # Step 1: Preprocess audio
            processed_audio, sample_rate = self.preprocess_audio(audio_file_path)
            
            # Save preprocessed audio temporarily for diarization
            temp_audio_path = str(Path(audio_file_path).parent / "temp_processed.wav")
            wavfile.write(temp_audio_path, sample_rate, (processed_audio * 32767).astype(np.int16))
            
            try:
                # Step 2: Parallel processing for better performance
                with ThreadPoolExecutor(max_workers=3) as executor:
                    # Submit tasks
                    diarization_future = executor.submit(self.perform_diarization, temp_audio_path)
                    transcription_future = executor.submit(self.transcribe_audio, audio_file_path)
                    
                    # Get results
                    diarization_data = diarization_future.result()
                    transcription_data = transcription_future.result()
                
                # Step 3: Emotion analysis on transcribed text
                text_segments = [seg['text'] for seg in transcription_data.get('segments', [])]
                emotion_data = self.analyze_emotions(text_segments)
                
                # Step 4: Keyphrase extraction from full transcript
                full_transcript = transcription_data.get('full_text', '')
                keyphrase_data = self.extract_keyphrases(full_transcript)
                
                # Step 5: Generate meeting summary
                summary_data = self.generate_summary(full_transcript)
                
                # Step 6: Merge all results
                final_results = self.merge_results(diarization_data, transcription_data, emotion_data, keyphrase_data, summary_data)
                
                # Add processing metadata
                processing_time = time.time() - start_time
                final_results['processing_metadata'] = {
                    'processing_time_seconds': round(processing_time, 2),
                    'audio_file': os.path.basename(audio_file_path),
                    'meeting_id': meeting_id,
                    'processed_at': datetime.now().isoformat(),
                    'models_used': {
                        'whisper': 'base',
                        'diarization': 'pyannote/speaker-diarization-3.1',
                        'emotion': 'j-hartmann/emotion-english-distilroberta-base',
                        'keyphrase_extraction': 'ml6team/keyphrase-extraction-distilbert-inspec',
                        'summarization': 'facebook/bart-large-cnn'
                    }
                }
                
                logger.info(f"Processing completed in {processing_time:.2f} seconds")
                
                # Save results to JSON file
                self._save_results(final_results, audio_file_path, meeting_id)
                
                return final_results
                
            finally:
                # Clean up temporary file
                if os.path.exists(temp_audio_path):
                    os.remove(temp_audio_path)
                
                # Memory cleanup
                torch.cuda.empty_cache() if torch.cuda.is_available() else None
                gc.collect()
                
        except Exception as e:
            logger.error(f"Error processing meeting file: {e}")
            raise
    
    def _save_results(self, results: Dict, audio_file_path: str, meeting_id: str):
        """Save processing results to JSON file"""
        try:
            # Create results file path
            audio_path = Path(audio_file_path)
            results_file = audio_path.parent / f"{meeting_id}_analysis.json"
            
            # Save results
            with open(results_file, 'w') as f:
                json.dump(results, f, indent=2, ensure_ascii=False)
            
            logger.info(f"Results saved to: {results_file}")
            
        except Exception as e:
            logger.error(f"Error saving results: {e}")


def process_meeting_audio(meeting_id: str, audio_file_path: str) -> Dict:
    """
    Main function to process a meeting audio file
    This is the function that will be called from the Flask app
    
    Args:
        meeting_id: Unique meeting identifier
        audio_file_path: Path to the audio file to process
        
    Returns:
        Dictionary containing analysis results
    """
    try:
        if not AUDIO_LIBS_AVAILABLE:
            # Return mock results when libraries are not available
            return create_mock_results(meeting_id, audio_file_path)
        
        processor = MeetingAudioProcessor()
        results = processor.process_meeting_file(audio_file_path, meeting_id)
        return results
        
    except Exception as e:
        logger.error(f"Failed to process meeting audio: {e}")
        # Return error results instead of crashing
        return create_error_results(meeting_id, audio_file_path, str(e))


def create_mock_results(meeting_id: str, audio_file_path: str) -> Dict:
    """
    Create mock results when audio processing libraries are not available
    This allows the Flask app to run in demo mode
    """
    return {
        'segments': [
            {
                'start': 0.0,
                'end': 10.0,
                'speaker': 'SPEAKER_00',
                'text': 'This is a demo transcript segment from the first speaker.',
                'emotion': 'neutral',
                'emotion_confidence': 0.8
            },
            {
                'start': 10.0,
                'end': 20.0,
                'speaker': 'SPEAKER_01', 
                'text': 'This is a demo transcript segment from the second speaker.',
                'emotion': 'positive',
                'emotion_confidence': 0.7
            }
        ],
        'speakers': {
            'SPEAKER_00': {
                'total_time': 15.5,
                'segments_count': 3,
                'speaking_time': '0.3 minutes'
            },
            'SPEAKER_01': {
                'total_time': 12.8,
                'segments_count': 2,
                'speaking_time': '0.2 minutes'
            }
        },
        'emotions': {
            'neutral': 60.0,
            'positive': 25.0,
            'negative': 15.0
        },
        'keyphrases': [
            'demo transcript',
            'audio processing',
            'demonstration purposes', 
            'mock data',
            'processing libraries'
        ],
        'keyphrase_count': 5,
        'transcript': 'This is a demo transcript. The audio processing libraries are not installed, so this is mock data for demonstration purposes.',
        'summary': {
            'total_speakers': 2,
            'total_segments': 2,
            'total_duration': 20.0,
            'total_keyphrases': 5,
            'processed_at': datetime.now().isoformat()
        },
        'processing_metadata': {
            'processing_time_seconds': 1.0,
            'audio_file': os.path.basename(audio_file_path),
            'meeting_id': meeting_id,
            'processed_at': datetime.now().isoformat(),
            'demo_mode': True,
            'note': 'This is demo data. Install required packages for real audio processing.'
        }
    }


def create_error_results(meeting_id: str, audio_file_path: str, error_message: str) -> Dict:
    """
    Create error results when processing fails
    """
    return {
        'segments': [],
        'speakers': {},
        'emotions': {},
        'keyphrases': [],
        'keyphrase_count': 0,
        'transcript': '',
        'summary': {
            'total_speakers': 0,
            'total_segments': 0,
            'total_duration': 0,
            'total_keyphrases': 0,
            'processed_at': datetime.now().isoformat(),
            'error': True
        },
        'processing_metadata': {
            'processing_time_seconds': 0,
            'audio_file': os.path.basename(audio_file_path),
            'meeting_id': meeting_id,
            'processed_at': datetime.now().isoformat(),
            'error': error_message
        }
    }


if __name__ == "__main__":
    # Test the processor with a sample file
    import sys
    
    if len(sys.argv) != 3:
        print("Usage: python audio_processor.py <meeting_id> <audio_file_path>")
        sys.exit(1)
    
    meeting_id = sys.argv[1]
    audio_file_path = sys.argv[2]
    
    try:
        results = process_meeting_audio(meeting_id, audio_file_path)
        print("Processing completed successfully!")
        print(f"Results: {json.dumps(results['summary'], indent=2)}")
        
    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)