import { useState, useRef, useCallback, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Image, Paperclip, Mic, Smile, Loader2, StopCircle, X, Clock, Lock, LockOpen, Trash2, Sparkles, ChevronLeft, ChevronUp } from 'lucide-react';
import { triggerHapticVibration } from '@/lib/notifications';
import { toast } from 'sonner';
import data from '@emoji-mart/data';
import Picker from '@emoji-mart/react';
import { motion, AnimatePresence } from 'framer-motion';
import { SchedulePicker, ScheduledMessages } from '@/components/scheduling';
import { useScheduledMessages } from '@/hooks/useScheduledMessages';
import { GifPicker } from './GifPicker';
import { encryptMessage } from '@/lib/crypto';
import { useSocket } from '@/hooks/useSocket';

// Spicy devil emoji icon component
function DevilIcon({ className }: { className?: string }) {
  return (
    <span className={className} role="img" aria-label="spicy">
      😈
    </span>
  );
}

// Animation variants
const inputContainerVariants = {
  initial: { y: 20, opacity: 0 },
  animate: { y: 0, opacity: 1, transition: { duration: 0.3 } },
};

const emojiPickerVariants = {
  initial: { opacity: 0, scale: 0.9, y: 20 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 400, damping: 25 }
  },
  exit: {
    opacity: 0,
    scale: 0.9,
    y: 20,
    transition: { duration: 0.15 }
  },
};

const recordingPulseVariants = {
  animate: {
    scale: [1, 1.2, 1],
    opacity: [1, 0.8, 1],
    transition: {
      duration: 1.5,
      repeat: Infinity,
      ease: 'easeInOut' as const,
    },
  },
};

const sendButtonVariants = {
  idle: { scale: 1, rotate: 0 },
  sending: {
    scale: [1, 0.9, 1],
    rotate: [0, -10, 10, 0],
    transition: { duration: 0.3 }
  },
  hover: { scale: 1.1 },
  tap: { scale: 0.9 },
};

const actionButtonVariants = {
  hover: { scale: 1.1, y: -2 },
  tap: { scale: 0.9 },
};

export function ChatInput() {
  const { couple, profile } = useAuth();
  const { emit } = useSocket();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingLocked, setIsRecordingLocked] = useState(false);
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSchedulePicker, setShowSchedulePicker] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [isSpicyMode, setIsSpicyMode] = useState(false);
  const [audioLevels, setAudioLevels] = useState<number[]>(new Array(30).fill(4));
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const micPointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const { scheduleMessage } = useScheduledMessages();

  // AI Slash Commands states
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [imageRatio, setImageRatio] = useState('1:1');
  const [imageSize, setImageSize] = useState('1K');
  const [imageModel, setImageModel] = useState('gemini-3.1-flash-image-preview');
  const [videoRatio, setVideoRatio] = useState('16:9');
  const [videoRes, setVideoRes] = useState('720p');
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiGenProgress, setAiGenProgress] = useState('');

  const COMMANDS = [
    {
      name: '/image',
      description: 'Generate high-quality images with custom size & aspect ratio using Gemini',
      placeholder: '/image A cute puppy playing in a beautiful garden',
    },
    {
      name: '/video',
      description: 'Generate stunning, fast video from a text prompt using Veo 3',
      placeholder: '/video A scenic waterfall in a golden sunrise, slow motion',
    },
    {
      name: '/animate',
      description: 'Animate the last shared photo in chat into a beautiful Veo video',
      placeholder: '/animate subtle romantic zoom with falling cherry blossom petals',
    },
    {
      name: '/ask',
      description: 'Ask Gemini a local connection question backed by Google Search grounding',
      placeholder: '/ask romantic cozy date night spots with a garden in Seattle',
    },
  ];

  useEffect(() => {
    if (message.startsWith('/')) {
      setShowSlashMenu(true);
    } else {
      setShowSlashMenu(false);
    }
  }, [message]);

  // Handle mobile visual viewport (virtual keyboard opening/closing)
  useEffect(() => {
    const handleViewportChange = () => {
      if (document.activeElement === inputRef.current || isFocused) {
        setTimeout(() => {
          inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 100);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
    }

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
    };
  }, [isFocused]);

  const selectCommand = (cmd: string) => {
    setMessage(cmd + ' ');
    setShowSlashMenu(false);
    inputRef.current?.focus();
  };

  // Typing indicator broadcast
  const broadcastTyping = useCallback(() => {
    if (!couple || !profile) return;

    const channel = supabase.channel(`typing:${couple.id}`);
    channel.send({
      type: 'broadcast',
      event: 'typing',
      payload: { user_id: profile.user_id },
    });
  }, [couple, profile]);

  // Recording indicator broadcast
  const broadcastRecording = useCallback((isRecording: boolean) => {
    if (!couple || !profile) return;

    const channel = supabase.channel(`typing:${couple.id}`);
    channel.send({
      type: 'broadcast',
      event: 'recording',
      payload: { user_id: profile.user_id, isRecording },
    });
  }, [couple, profile]);

  // Debounced typing indicator
  useEffect(() => {
    if (!message.trim()) return;

    const timeout = setTimeout(broadcastTyping, 500);
    return () => clearTimeout(timeout);
  }, [message, broadcastTyping]);

  // Recording timer
  useEffect(() => {
    if (isRecording) {
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      setRecordingDuration(0);
    }

    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, [isRecording]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Set up audio analysis for real-time visualization
      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      // Start visualization loop
      const updateVisualization = () => {
        if (!analyserRef.current) return;

        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);

        // Map frequency data to our visualization bars
        const levels = Array.from({ length: 28 }, (_, i) => {
          const index = Math.floor((i / 28) * dataArray.length);
          const value = dataArray[index] || 0;
          return Math.max(4, (value / 255) * 28 + 4);
        });

        setAudioLevels(levels);
        animationFrameRef.current = requestAnimationFrame(updateVisualization);
      };

      updateVisualization();

      // Initialize SpeechRecognition if available in browser
      setSpeechTranscript('');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = 'en-US';

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          recognition.onresult = (event: any) => {
            let liveText = '';
            for (let i = 0; i < event.results.length; i++) {
              liveText += event.results[i][0].transcript;
            }
            if (liveText.trim()) {
              setSpeechTranscript(liveText.trim());
            }
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          recognition.onerror = (e: any) => {
            console.warn('SpeechRecognition notice:', e);
          };

          recognition.start();
          recognitionRef.current = recognition;
        } catch (e) {
          console.warn('SpeechRecognition initialization skipped:', e);
        }
      }

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        await sendVoiceMessage(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setIsRecordingLocked(false);
      broadcastRecording(true);
      triggerHapticVibration(40);
    } catch (err: unknown) {
      console.error('Error accessing microphone:', err);
      const isPermissionDenied = 
        (err as { name?: string })?.name === 'NotAllowedError' ||
        (err as { name?: string })?.name === 'PermissionDeniedError' ||
        String((err as { message?: string })?.message || '').toLowerCase().includes('permission');

      if (isPermissionDenied) {
        toast.error('Microphone access denied. Please grant microphone permission in your browser settings to record voice notes.', {
          duration: 5000,
        });
      } else {
        toast.error('Could not access microphone. Please check your audio input device.');
      }
      setIsRecording(false);
      setIsRecordingLocked(false);
    }
  };

  const stopRecording = () => {
    // Clean up SpeechRecognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
      recognitionRef.current = null;
    }

    // Clean up audio analysis
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevels(new Array(28).fill(4));

    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsRecordingLocked(false);
      broadcastRecording(false);
    }
  };

  const cancelRecording = () => {
    // Clean up SpeechRecognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
      recognitionRef.current = null;
    }

    // Clean up audio analysis
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevels(new Array(28).fill(4));

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      setIsRecordingLocked(false);
      broadcastRecording(false);
      setSpeechTranscript('');
      toast.info('Voice message cancelled');
      triggerHapticVibration([30, 30]);
    }
  };

  const sendVoiceMessage = async (audioBlob: Blob) => {
    if (!couple || !profile) return;

    setUploading(true);
    try {
      const fileName = `${profile.user_id}/${Date.now()}.webm`;

      const { error: uploadError } = await supabase.storage
        .from('couple-media')
        .upload(fileName, audioBlob);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('couple-media')
        .getPublicUrl(fileName);

      const rawTranscript = speechTranscript.trim() ? speechTranscript.trim() : '🎤 Voice message';
      const encryptedContent = await encryptMessage(rawTranscript, couple.id);

      const { error: messageError } = await supabase.from('messages').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
        message_type: 'voice',
        content: encryptedContent,
        file_url: urlData.publicUrl,
        file_name: speechTranscript.trim() ? 'Voice Message with Transcript' : 'Voice Message',
        private: isSpicyMode,
      });

      if (messageError) throw messageError;
      toast.success('Voice message sent! 💕');
      emit('notify:message', {
        coupleId: couple.id,
        senderId: profile.user_id,
        senderName: profile.display_name || 'Partner',
        preview: speechTranscript.trim() 
          ? `🎤 Voice Note: "${speechTranscript.substring(0, 30)}..."` 
          : '🎤 Sent a voice message',
      });
      setSpeechTranscript('');
      inputRef.current?.focus();
    } catch (err) {
      console.error('Error sending voice message:', err);
      toast.error('Failed to send voice message');
    } finally {
      setUploading(false);
    }
  };

  const handleSlashCommand = async () => {
    const text = message.trim();
    const parts = text.split(/\s+/);
    const command = parts[0].toLowerCase();
    const prompt = text.substring(command.length).trim();

    if (!couple || !profile) return;

    if (!prompt && command !== '/animate') {
      toast.error(`Please provide a prompt. Example: ${command} a romantic sunset picnic`);
      return;
    }

    setIsGeneratingAI(true);
    setAiGenProgress('Connecting to Gemini AI...');

    try {
      if (command === '/image') {
        setAiGenProgress('🎨 Creating image via Gemini (this will take a few seconds)...');
        const response = await fetch('/api/ai/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            coupleId: couple.id,
            options: {
              model: imageModel,
              aspectRatio: imageRatio,
              imageSize: imageSize
            }
          })
        });

        if (!response.ok) {
          const errData = await response.json();
          throw new Error(errData.message || 'Image generation failed. Ensure your API key has paid access if requesting high-resolution models.');
        }

        const data = await response.json();
        
        setAiGenProgress('🔒 Encrypting & sharing with your partner...');
        const encryptedContent = await encryptMessage(`AI Generated Image: "${prompt}"`, couple.id);
        const { error } = await supabase.from('messages').insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content: encryptedContent,
          message_type: 'image',
          file_url: data.publicUrl,
          private: isSpicyMode,
        });

        if (error) throw error;
        emit('notify:message', {
          coupleId: couple.id,
          senderId: profile.user_id,
          senderName: profile.display_name || 'Partner',
          preview: `🎨 Generated an AI photo: "${prompt}"`,
        });
        setMessage('');
        toast.success('AI Image generated and shared! 🎨');
      }
      else if (command === '/video') {
        setAiGenProgress('🎬 Initiating Veo Video Generation (veo-3.1-fast)...');
        const initRes = await fetch('/api/ai/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            options: {
              model: 'veo-3.1-fast-generate-preview',
              aspectRatio: videoRatio,
              resolution: videoRes
            }
          })
        });

        if (!initRes.ok) {
          const errData = await initRes.json();
          throw new Error(errData.message || 'Video generation failed');
        }

        const { operationName } = await initRes.json();
        
        let done = false;
        let attempts = 0;
        const maxAttempts = 60; // 5 minutes max

        while (!done && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
          attempts++;
          setAiGenProgress(`🎬 Veo is crafting your video... [Polling status, attempt ${attempts}]`);

          const statusRes = await fetch('/api/ai/video-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operationName })
          });

          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData.done) {
              done = true;
            }
          }
        }

        if (!done) {
          throw new Error('Video generation timed out. Please try again.');
        }

        setAiGenProgress('📥 Uploading Veo video to shared storage...');
        const downloadRes = await fetch('/api/ai/video-download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operationName, coupleId: couple.id })
        });

        if (!downloadRes.ok) {
          throw new Error('Failed to download/upload video');
        }

        const data = await downloadRes.json();

        setAiGenProgress('🔒 Encrypting & sharing with your partner...');
        const encryptedContent = await encryptMessage(`AI Generated Video: "${prompt}"`, couple.id);
        const { error } = await supabase.from('messages').insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content: encryptedContent,
          message_type: 'video',
          file_url: data.publicUrl,
          private: isSpicyMode,
        });

        if (error) throw error;
        setMessage('');
        toast.success('Veo video generated and shared! 📹');
      }
      else if (command === '/animate') {
        setAiGenProgress('🔍 Finding the last image shared in chat...');
        const { data: lastMessages, error: fetchErr } = await supabase
          .from('messages')
          .select('file_url')
          .eq('couple_id', couple.id)
          .eq('message_type', 'image')
          .order('created_at', { ascending: false })
          .limit(1);

        if (fetchErr) throw fetchErr;
        const lastImageUrl = lastMessages?.[0]?.file_url;
        if (!lastImageUrl) {
          throw new Error('No shared images found in chat history. Upload or generate a photo first!');
        }

        setAiGenProgress('📥 Downloading and preparing image for animation...');
        const imgFetch = await fetch(lastImageUrl);
        if (!imgFetch.ok) throw new Error('Could not fetch the source image');
        const imgBlob = await imgFetch.blob();
        
        const base64Encode = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const res = reader.result as string;
            const base64 = res.split(',')[1];
            resolve(base64);
          };
          reader.onerror = reject;
          reader.readAsDataURL(imgBlob);
        });

        setAiGenProgress('🎬 Initiating Veo Image Animation...');
        const initRes = await fetch('/api/ai/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: prompt || 'Animate this photo with natural movement',
            options: {
              model: 'veo-3.1-fast-generate-preview',
              aspectRatio: videoRatio,
              resolution: videoRes,
              imageBytes: base64Encode,
              mimeType: imgBlob.type
            }
          })
        });

        if (!initRes.ok) {
          const errData = await initRes.json();
          throw new Error(errData.message || 'Animation initiation failed');
        }

        const { operationName } = await initRes.json();

        let done = false;
        let attempts = 0;
        const maxAttempts = 60;

        while (!done && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 5000));
          attempts++;
          setAiGenProgress(`🎬 Veo is animating... [Polling status, attempt ${attempts}]`);

          const statusRes = await fetch('/api/ai/video-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ operationName })
          });

          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData.done) {
              done = true;
            }
          }
        }

        if (!done) {
          throw new Error('Animation timed out. Please try again.');
        }

        setAiGenProgress('📥 Uploading animated video to shared storage...');
        const downloadRes = await fetch('/api/ai/video-download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ operationName, coupleId: couple.id })
        });

        if (!downloadRes.ok) {
          throw new Error('Failed to download/upload animated video');
        }

        const data = await downloadRes.json();

        setAiGenProgress('🔒 Encrypting & sharing with your partner...');
        const encryptedContent = await encryptMessage(`AI Animated Photo: "${prompt || 'Veo Animation'}"`, couple.id);
        const { error: insertErr } = await supabase.from('messages').insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content: encryptedContent,
          message_type: 'video',
          file_url: data.publicUrl,
          private: isSpicyMode,
        });

        if (insertErr) throw insertErr;
        emit('notify:message', {
          coupleId: couple.id,
          senderId: profile.user_id,
          senderName: profile.display_name || 'Partner',
          preview: `📹 Generated an AI video: "${prompt || 'Veo Animation'}"`,
        });
        setMessage('');
        toast.success('Photo animated into video successfully! 📹');
      }
      else if (command === '/ask') {
        setAiGenProgress('🌐 Gemini is analyzing local maps data...');
        const res = await fetch('/api/ai/grounded-ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt })
        });

        if (!res.ok) {
          throw new Error('Grounded search failed');
        }

        const data = await res.json();

        setAiGenProgress('🔒 Encrypting & sharing with your partner...');
        const encryptedContent = await encryptMessage(`💡 Gemini Grounded Ask: "${prompt}"\n\n${data.answer}`, couple.id);
        const { error } = await supabase.from('messages').insert({
          couple_id: couple.id,
          sender_id: profile.user_id,
          content: encryptedContent,
          message_type: 'text',
          private: isSpicyMode,
        });

        if (error) throw error;
        emit('notify:message', {
          coupleId: couple.id,
          senderId: profile.user_id,
          senderName: profile.display_name || 'Partner',
          preview: `💡 Asked Gemini: "${prompt}"`,
        });
        setMessage('');
        toast.success('Gemini grounded answer shared! 💡');
      } else {
        throw new Error(`Unknown command: ${command}`);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'AI Generation failed');
    } finally {
      setIsGeneratingAI(false);
      setAiGenProgress('');
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !couple || !profile) return;

    if (message.trim().startsWith('/')) {
      handleSlashCommand();
      return;
    }

    setSending(true);
    try {
      // Encrypt message content for E2EE using unique couple ID
      const encryptedContent = await encryptMessage(message.trim(), couple.id);

      const { error } = await supabase.from('messages').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
        content: encryptedContent,
        message_type: 'text',
        private: isSpicyMode,
      });

      if (error) throw error;
      setMessage('');
      emit('notify:message', {
        coupleId: couple.id,
        senderId: profile.user_id,
        senderName: profile.display_name || 'Partner',
        preview: message.trim(),
      });
      // Keep focus on input for rapid messaging
      inputRef.current?.focus();
      if (isSpicyMode) {
        toast.success('Spicy message sent! 😈');
        setIsSpicyMode(false);
      }
    } catch (err) {
      toast.error('Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleScheduleMessage = async (scheduledFor: Date) => {
    if (!message.trim()) return;

    await scheduleMessage.mutateAsync({
      content: message.trim(),
      scheduledFor,
    });
    setMessage('');
    setShowSchedulePicker(false);
  };

  const sendGif = async (gifUrl: string) => {
    // Optimistic close
    setShowGifPicker(false);

    if (!couple || !profile) {
      console.error('Missing couple or profile data');
      toast.error('Unable to send message: Profile data missing');
      return;
    }

    setSending(true);
    try {
      console.log('Sending GIF:', gifUrl); // Debug log
      // We use 'image' type for GIFs to allow them to work with current schema constraints
      // and to enable spicy mode blurring which is supported on image type
      const { error } = await supabase.from('messages').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
        message_type: 'image',
        file_url: gifUrl,
        gif_url: gifUrl,
        content: 'GIF',
        private: isSpicyMode,
      });

      if (error) throw error;
      emit('notify:message', {
        coupleId: couple.id,
        senderId: profile.user_id,
        senderName: profile.display_name || 'Partner',
        preview: '📸 Sent you a GIF',
      });

      // Keep focus on input
      inputRef.current?.focus();
      if (isSpicyMode) {
        toast.success('Spicy GIF sent! 😈');
        setIsSpicyMode(false);
      } else {
        toast.success('GIF sent!');
      }
    } catch (err) {
      console.error('GIF send error:', err);
      toast.error('Failed to send GIF');
      // If failed, maybe we should reopen? But probably better to just show error.
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'image' | 'file'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !couple || !profile) return;

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${profile.user_id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('couple-media')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('couple-media')
        .getPublicUrl(fileName);

      const messageType = file.type.startsWith('video/') ? 'video' : type;

      const { error: messageError } = await supabase.from('messages').insert({
        couple_id: couple.id,
        sender_id: profile.user_id,
        message_type: messageType,
        file_url: urlData.publicUrl,
        file_name: file.name,
        private: isSpicyMode,
      });

      if (messageError) throw messageError;

      const previewText = messageType === 'image' ? '📸 Sent you a photo' :
                          messageType === 'video' ? '📹 Sent you a video' :
                          `📎 Shared file: ${file.name}`;
      emit('notify:message', {
        coupleId: couple.id,
        senderId: profile.user_id,
        senderName: profile.display_name || 'Partner',
        preview: previewText,
      });

      if (isSpicyMode) {
        toast.success('Spicy file sent! 😈');
        setIsSpicyMode(false);
      } else {
        toast.success('File sent!');
      }
    } catch (err) {
      toast.error('Failed to upload file');
    } finally {
      setUploading(false);
      if (e.target) e.target.value = '';
      inputRef.current?.focus();
    }
  };

  const addEmoji = (emoji: { native: string }) => {
    setMessage((prev) => prev + emoji.native);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <motion.div
      variants={inputContainerVariants}
      initial="initial"
      animate="animate"
      className={`glass-card border-t border-border/50 px-4 py-3 relative flex-shrink-0 z-40 ${isSpicyMode ? 'ring-2 ring-purple-500/50 bg-purple-500/5' : ''}`}
    >
      {/* Spicy Mode Indicator */}
      <AnimatePresence>
        {isSpicyMode && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute -top-8 left-1/2 -translate-x-1/2 bg-purple-500 text-white text-xs px-3 py-1 rounded-full flex items-center gap-1"
          >
            <span>😈</span> Spicy mode ON - message will be blurred
          </motion.div>
        )}
      </AnimatePresence>

      {/* Schedule Picker */}
      <SchedulePicker
        isOpen={showSchedulePicker}
        onSchedule={handleScheduleMessage}
        onCancel={() => setShowSchedulePicker(false)}
      />

      {/* GIF Picker */}
      <GifPicker
        isOpen={showGifPicker}
        onSelect={sendGif}
        onClose={() => setShowGifPicker(false)}
      />

      {/* Emoji Picker */}
      <AnimatePresence>
        {showEmojiPicker && (
          <motion.div
            variants={emojiPickerVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="absolute bottom-full left-4 right-4 mb-2 z-50"
          >
            <div className="relative">
              <motion.button
                className="absolute -top-2 -right-2 z-10 bg-background border border-border rounded-full p-1 shadow-lg"
                onClick={() => setShowEmojiPicker(false)}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
              >
                <X className="h-4 w-4" />
              </motion.button>
              <Picker
                data={data}
                onEmojiSelect={addEmoji}
                theme="auto"
                previewPosition="none"
                skinTonePosition="none"
                maxFrequentRows={2}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-4xl mx-auto relative">
        {/* AI Generation Loading Indicator */}
        <AnimatePresence>
          {isGeneratingAI && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute left-0 right-0 -top-16 bg-gradient-to-r from-primary/95 to-pink-500/95 text-white text-xs px-4 py-2.5 rounded-xl flex items-center justify-between shadow-romantic backdrop-blur-sm border border-white/10 z-50"
            >
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-white" />
                <span className="font-medium">{aiGenProgress}</span>
              </div>
              <span className="opacity-70 text-[10px] uppercase font-mono tracking-wider text-white">Gemini Active</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Slash Commands Dropdown */}
        <AnimatePresence>
          {showSlashMenu && !isGeneratingAI && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: 0.95 }}
              className="absolute bottom-full left-0 right-0 mb-3 bg-background/95 border border-border/85 rounded-xl shadow-romantic max-h-60 overflow-y-auto p-1.5 z-50 backdrop-blur-md"
            >
              <div className="px-2 py-1 text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/50 mb-1">
                Select AI Spark Generation Command
              </div>
              {COMMANDS.map((cmd) => (
                <button
                  key={cmd.name}
                  onClick={() => selectCommand(cmd.name)}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-primary/5 hover:text-primary transition-all flex flex-col gap-0.5 group"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm font-semibold text-primary group-hover:scale-105 transition-transform">
                      {cmd.name}
                    </span>
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground font-mono">
                      gemini
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground line-clamp-1">
                    {cmd.description}
                  </span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Settings Bar for active slash command */}
        <AnimatePresence>
          {!isGeneratingAI && (message.startsWith('/image') || message.startsWith('/video') || message.startsWith('/animate') || message.startsWith('/ask')) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="border-b border-border/40 pb-2 mb-2 overflow-hidden flex flex-wrap gap-2 items-center text-xs text-muted-foreground"
            >
              {message.startsWith('/image') && (
                <>
                  <span className="font-bold text-primary mr-1">🎨 Image Options:</span>
                  <div className="flex gap-1 bg-muted p-0.5 rounded-full ring-1 ring-border/50">
                    <button
                      onClick={() => setImageModel('gemini-3.1-flash-image-preview')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${imageModel === 'gemini-3.1-flash-image-preview' ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                    >
                      Flash 3.1
                    </button>
                    <button
                      onClick={() => setImageModel('gemini-3-pro-image-preview')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${imageModel === 'gemini-3-pro-image-preview' ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                    >
                      Pro 3.0
                    </button>
                  </div>
                  <div className="flex gap-1 bg-muted p-0.5 rounded-full ring-1 ring-border/50">
                    {['1:1', '16:9', '9:16', '3:2', '4:3', '21:9'].map((ratio) => (
                      <button
                        key={ratio}
                        onClick={() => setImageRatio(ratio)}
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium transition-colors ${imageRatio === ratio ? 'bg-primary/80 text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 bg-muted p-0.5 rounded-full ring-1 ring-border/50">
                    {['1K', '2K', '4K'].map((sz) => (
                      <button
                        key={sz}
                        onClick={() => setImageSize(sz)}
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium transition-colors ${imageSize === sz ? 'bg-primary/80 text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {(message.startsWith('/video') || message.startsWith('/animate')) && (
                <>
                  <span className="font-bold text-pink-500 mr-1">🎬 Veo Video Options:</span>
                  <div className="flex gap-1 bg-muted p-0.5 rounded-full ring-1 ring-border/50">
                    {['16:9', '9:16'].map((ratio) => (
                      <button
                        key={ratio}
                        onClick={() => setVideoRatio(ratio)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-colors ${videoRatio === ratio ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                      >
                        {ratio === '16:9' ? 'Landscape (16:9)' : 'Portrait (9:16)'}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 bg-muted p-0.5 rounded-full ring-1 ring-border/50">
                    {['720p', '1080p'].map((res) => (
                      <button
                        key={res}
                        onClick={() => setVideoRes(res)}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition-colors ${videoRes === res ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:text-foreground'}`}
                      >
                        {res}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {message.startsWith('/ask') && (
                <div className="flex items-center gap-1 bg-green-500/10 text-green-600 px-2 py-0.5 rounded-full ring-1 ring-green-500/20 text-[10px] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  Google Search Grounding & Local Connection Intelligence Enabled
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Recording State */}
        <AnimatePresence mode="wait">
          {isRecording ? (
            <motion.div
              key="recording"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex flex-col gap-2 w-full"
            >
              {/* Real-time SpeechRecognition Transcript Live Preview */}
              {speechTranscript && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-primary/10 via-pink-500/10 to-primary/10 border border-primary/20 text-xs flex items-center gap-2 text-foreground shadow-sm"
                >
                  <Sparkles className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-primary mr-1">Transcribing:</span>
                    <span className="italic font-medium text-foreground break-words">&ldquo;{speechTranscript}&rdquo;</span>
                  </div>
                </motion.div>
              )}

              <div className="flex items-center gap-3 w-full justify-between">
                {/* Cancel / Trash Button */}
                <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={cancelRecording}
                    className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-full h-10 w-10 shrink-0"
                    title="Cancel recording"
                  >
                    <Trash2 className="h-5 w-5" />
                  </Button>
                </motion.div>

                {/* Lock Status / Drag Guidance */}
                {!isRecordingLocked ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground overflow-hidden">
                    <div className="flex items-center gap-1 text-muted-foreground animate-pulse">
                      <ChevronLeft className="h-4 w-4" />
                      <span>Slide left to cancel</span>
                    </div>
                    <span className="opacity-30">•</span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsRecordingLocked(true);
                        triggerHapticVibration([30, 40, 50]);
                      }}
                      className="flex items-center gap-1 text-primary hover:underline font-semibold"
                    >
                      <ChevronUp className="h-4 w-4 animate-bounce" />
                      <span>Slide up to lock</span>
                      <LockOpen className="h-3.5 w-3.5 ml-0.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold border border-primary/20">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Hands-Free Locked</span>
                  </div>
                )}

                {/* Audio Waveform & Timer */}
                <div className="flex-1 flex items-center gap-2 justify-end min-w-0">
                  <motion.div
                    variants={recordingPulseVariants}
                    animate="animate"
                    className="w-2.5 h-2.5 rounded-full bg-red-500 flex-shrink-0"
                  />
                  <div className="flex gap-0.5 items-center justify-center h-7 max-w-[120px] sm:max-w-[180px] overflow-hidden">
                    {audioLevels.map((level, i) => (
                      <motion.span
                        key={i}
                        className="w-1 bg-gradient-to-t from-primary to-pink-500 rounded-full"
                        style={{ height: `${level}px` }}
                        initial={false}
                        animate={{ height: `${level}px` }}
                        transition={{ duration: 0.05 }}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-foreground tabular-nums flex-shrink-0">
                    {formatDuration(recordingDuration)}
                  </span>
                </div>

                {/* Draggable Mic / Send Button */}
                {!isRecordingLocked ? (
                  <motion.div
                    drag
                    dragConstraints={{ left: -140, right: 0, top: -80, bottom: 0 }}
                    dragElastic={0.15}
                    onDrag={(_, info) => {
                      if (info.offset.x < -90) {
                        cancelRecording();
                      } else if (info.offset.y < -50) {
                        setIsRecordingLocked(true);
                        triggerHapticVibration([30, 40, 50]);
                        toast.success('Recording locked 🔒');
                      }
                    }}
                    className="touch-none"
                  >
                    <Button
                      onClick={stopRecording}
                      className="rounded-full h-11 w-11 p-0 bg-red-500 hover:bg-red-600 text-white shadow-md animate-pulse shrink-0"
                      title="Tap to send, drag up to lock, drag left to cancel"
                    >
                      <Mic className="h-5 w-5" />
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                    <Button
                      onClick={stopRecording}
                      className="rounded-full h-11 w-11 p-0 bg-gradient-to-br from-primary to-pink-500 hover:shadow-glow text-white shadow-md shrink-0"
                      title="Send voice note"
                    >
                      <Send className="h-5 w-5" />
                    </Button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="input"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex items-center gap-1 min-w-0"
            >
              {/* Hidden file inputs */}
              <input
                type="file"
                ref={imageInputRef}
                accept="image/*,video/*"
                onChange={(e) => handleFileUpload(e, 'image')}
                className="hidden"
              />
              <input
                type="file"
                ref={fileInputRef}
                accept=".pdf,.doc,.docx,.txt,.zip"
                onChange={(e) => handleFileUpload(e, 'file')}
                className="hidden"
              />

              {/* Action Buttons */}
              <div className="flex gap-0.5 flex-shrink-0 items-center">
                <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => imageInputRef.current?.click()}
                    disabled={uploading}
                    className="text-muted-foreground hover:text-primary h-9 w-9 shrink-0"
                  >
                    <Image className="h-4 w-4" />
                  </Button>
                </motion.div>
                <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="text-muted-foreground hover:text-primary h-9 w-9 shrink-0"
                  >
                    <Paperclip className="h-4 w-4" />
                  </Button>
                </motion.div>
                <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowGifPicker(!showGifPicker)}
                    disabled={uploading || sending}
                    className="text-muted-foreground hover:text-primary h-9 w-9 shrink-0 font-bold text-[10px]"
                  >
                    GIF
                  </Button>
                </motion.div>

                <motion.div variants={actionButtonVariants} whileHover="hover" whileTap="tap">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsSpicyMode(!isSpicyMode)}
                    disabled={uploading || sending}
                    className={`h-9 w-9 shrink-0 text-base ${isSpicyMode ? 'bg-purple-500/20 text-purple-500' : 'text-muted-foreground hover:text-purple-500'}`}
                  >
                    <DevilIcon />
                  </Button>
                </motion.div>
              </div>

              {/* Text Input */}
              <motion.div
                className="flex-1 relative"
                animate={{
                  scale: isFocused ? 1.01 : 1,
                }}
                transition={{ duration: 0.2 }}
              >
                <Input
                  ref={inputRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onFocus={() => {
                    setIsFocused(true);
                    setTimeout(() => {
                      inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }, 150);
                  }}
                  onBlur={() => setIsFocused(false)}
                  placeholder="Message..."
                  disabled={sending || uploading}
                  className="pr-12 bg-muted border border-border focus:border-primary/40 focus:ring-2 focus:ring-primary/30 rounded-full h-11 px-4 text-foreground placeholder:text-muted-foreground/50 caret-foreground"
                />
                <div className="absolute right-1 top-1/2 -translate-y-1/2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="h-9 w-9 text-muted-foreground hover:text-primary hover:scale-110 transition-transform"
                  >
                    <Smile className="h-5 w-5" />
                  </Button>
                </div>
              </motion.div>

              {/* Voice / Send Button */}
              <AnimatePresence mode="wait">
                {message.trim() ? (
                  <motion.div
                    key="send"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className="flex items-center gap-1"
                  >
                    {/* Schedule Button */}
                    <motion.button
                      onClick={() => setShowSchedulePicker(!showSchedulePicker)}
                      className="rounded-full h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-secondary transition-colors"
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                    >
                      <Clock className="h-4 w-4" />
                    </motion.button>

                    {/* Send Button */}
                    <motion.button
                      onClick={sendMessage}
                      disabled={sending || uploading}
                      className="rounded-full h-11 w-11 flex items-center justify-center bg-gradient-to-br from-primary to-pink-500 text-white shadow-lg hover:shadow-glow transition-shadow disabled:opacity-50"
                      variants={sendButtonVariants}
                      initial="idle"
                      animate={sending ? 'sending' : 'idle'}
                      whileHover="hover"
                      whileTap="tap"
                    >
                      {sending ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </motion.button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="mic"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className="flex items-center gap-2"
                  >
                    <motion.button
                      onClick={startRecording}
                      disabled={uploading}
                      className="rounded-full h-11 w-11 flex items-center justify-center bg-primary/10 text-primary hover:bg-primary/20 transition-colors disabled:opacity-50 ring-1 ring-primary/20"
                      variants={actionButtonVariants}
                      whileHover="hover"
                      whileTap="tap"
                    >
                      <Mic className="h-5 w-5" />
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
