/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { GoogleGenAI, Chat } from '@google/genai';

// --- Type Declarations for Browser APIs & Chart.js ---
declare const Chart: any;

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onstart: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
}

interface SpeechRecognitionEvent extends Event {
  results: {
    isFinal: boolean;
    [key: number]: { transcript: string };
  }[];
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

declare global {
  interface Window {
    SpeechRecognition: { new (): SpeechRecognition };
    webkitSpeechRecognition: { new (): SpeechRecognition };
  }
}

// --- DOM Element Selection ---
const welcomeContainer = document.getElementById('welcome-container') as HTMLElement;
const transcriptContainer = document.getElementById('transcript-container') as HTMLElement;
const orb = document.getElementById('orb') as HTMLButtonElement;
const statusText = document.getElementById('status-text') as HTMLElement;
const voiceToggle = document.getElementById('voice-toggle') as HTMLButtonElement;
const voiceOnIcon = document.getElementById('voice-on-icon') as HTMLElement;
const voiceOffIcon = document.getElementById('voice-off-icon') as HTMLElement;


let chat: Chat | null = null;
let recognition: SpeechRecognition | null = null;
let isVoiceEnabled = true;

// Enum for application states
enum AppState {
  Idle,
  Listening,
  Thinking,
  Speaking,
}
let currentState: AppState = AppState.Idle;

// Enum for chart types
enum ChartType {
    None,
    Learning,
    Feedback,
}

/**
 * Updates the UI based on the current application state.
 * @param {AppState} state The new state to transition to.
 * @param {string} [text] Optional text for the status display.
 */
function setUIState(state: AppState, text: string = '') {
  currentState = state;
  statusText.textContent = text;
  orb.classList.remove('listening', 'thinking');
  orb.disabled = false;

  switch (state) {
    case AppState.Idle:
      orb.setAttribute('aria-label', 'Start voice chat');
      break;
    case AppState.Listening:
      orb.classList.add('listening');
      orb.setAttribute('aria-label', 'Stop listening');
      statusText.textContent = 'Listening...';
      break;
    case AppState.Thinking:
      orb.classList.add('thinking');
      orb.setAttribute('aria-label', 'Processing your request');
      statusText.textContent = 'Thinking...';
      orb.disabled = true; // Disable orb while thinking
      break;
    case AppState.Speaking:
       orb.setAttribute('aria-label', 'Interrupt response');
       break;
  }
}

/**
 * Speaks the given message using the browser's Speech Synthesis API.
 * @param {string} message The text to be spoken.
 * @returns {Promise<void>} A promise that resolves when speaking is finished.
 */
function speakMessage(message: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!isVoiceEnabled || !('speechSynthesis' in window)) {
      setUIState(AppState.Idle);
      return resolve();
    }
    window.speechSynthesis.cancel(); // Cancel any previous speech

    const utterance = new SpeechSynthesisUtterance(message);
    setUIState(AppState.Speaking);

    utterance.onend = () => {
      setUIState(AppState.Idle);
      resolve();
    };
    utterance.onerror = (e) => {
        console.error("SpeechSynthesis Error:", e);
        setUIState(AppState.Idle);
        reject(e);
    };
    
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Initializes the Gemini chat instance.
 */
function initializeChat() {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
    const systemInstruction = `You are ELIZABETH, a helpful AI assistant. Your capabilities include website traffic/call management, email automation, client outreach, and continuous learning. Respond concisely and conversationally to user queries about your functions.`;
    
    chat = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: systemInstruction,
      }
    });
  } catch (error) {
    console.error("Failed to initialize AI Chat:", error);
    appendMessage("Error: Could not initialize the AI assistant.", 'model-message');
  }
}

/**
 * Appends a message to the chat transcript container and optionally a chart.
 * @param {string} message - The message text.
 * @param {string} className - The CSS class for the message bubble.
 * @param {ChartType} [chartType=ChartType.None] - The type of chart to render.
 */
function appendMessage(message: string, className: 'user-message' | 'model-message', chartType: ChartType = ChartType.None) {
    if (welcomeContainer.style.display !== 'none') {
        welcomeContainer.classList.add('fade-out');
        welcomeContainer.addEventListener('transitionend', () => {
            welcomeContainer.style.display = 'none';
            transcriptContainer.style.visibility = 'visible';
            transcriptContainer.style.opacity = '1';
        }, { once: true });
    }

    const messageElement = document.createElement('div');
    messageElement.classList.add('chat-message', className, 'fade-in');
    
    const textElement = document.createElement('p');
    textElement.textContent = message;
    messageElement.appendChild(textElement);

    if (chartType !== ChartType.None) {
        const chartContainer = document.createElement('div');
        chartContainer.className = 'chart-container';
        const canvas = document.createElement('canvas');
        chartContainer.appendChild(canvas);
        messageElement.appendChild(chartContainer);
        renderChart(canvas, chartType);
    }

    transcriptContainer.appendChild(messageElement);
    transcriptContainer.scrollTop = transcriptContainer.scrollHeight;
}


/**
 * Renders a Chart.js chart on the given canvas element.
 * @param {HTMLCanvasElement} canvas - The canvas to render the chart on.
 * @param {ChartType} chartType - The type of chart to render.
 */
function renderChart(canvas: HTMLCanvasElement, chartType: ChartType) {
    let config;
    if (chartType === ChartType.Learning) {
        config = {
            type: 'line',
            data: {
                labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
                datasets: [{
                    label: 'Model Accuracy',
                    data: [85, 87, 88, 90, 92, 94],
                    fill: false,
                    borderColor: '#4a4a4a',
                    tension: 0.1
                }]
            },
            options: { responsive: true, maintainAspectRatio: true }
        };
    } else if (chartType === ChartType.Feedback) {
        config = {
            type: 'doughnut',
            data: {
                labels: ['Positive', 'Neutral', 'For Review'],
                datasets: [{
                    label: 'User Feedback Analysis',
                    data: [300, 50, 25],
                    backgroundColor: ['#4caf50', '#ffeb3b', '#f44336'],
                }]
            },
            options: { responsive: true, maintainAspectRatio: true }
        };
    }
    if (config) {
        new Chart(canvas.getContext('2d'), config);
    }
}


/**
 * Sends a message to the Gemini API and handles the response.
 * @param {string} userInput The user's message.
 */
async function sendChatMessage(userInput: string) {
  if (!chat || userInput.trim() === '') return;

  appendMessage(userInput, 'user-message');
  setUIState(AppState.Thinking);

  let chartType = ChartType.None;
  const lowerCaseInput = userInput.toLowerCase();
  if (lowerCaseInput.includes('learning') || lowerCaseInput.includes('progress')) {
      chartType = ChartType.Learning;
  } else if (lowerCaseInput.includes('feedback') || lowerCaseInput.includes('analysis')) {
      chartType = ChartType.Feedback;
  }

  try {
    const response = await chat.sendMessage({ message: userInput });
    const modelResponse = response.text;
    appendMessage(modelResponse, 'model-message', chartType);
    await speakMessage(modelResponse);
  } catch (error) {
    console.error("Gemini API Error:", error);
    const errorMsg = "Sorry, I encountered an error. Please try again.";
    appendMessage(errorMsg, 'model-message');
    await speakMessage(errorMsg);
  }
}

/**
 * Initializes voice input functionality using the Web Speech API.
 */
function initializeVoiceInput() {
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionAPI) {
    console.warn("Speech Recognition API not supported.");
    orb.disabled = true;
    statusText.textContent = "Voice input is not supported on this browser.";
    return;
  }

  recognition = new SpeechRecognitionAPI();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onstart = () => {
    // State is already set to Listening in handleOrbClick
  };

  recognition.onend = () => {
    // If recognition ends and we are still in the listening state (e.g., timeout),
    // then transition back to idle.
    if (currentState === AppState.Listening) {
      setUIState(AppState.Idle);
    }
  };

  recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
    console.error('Speech recognition error:', event.error);
    if (event.error === 'no-speech') {
        setUIState(AppState.Idle, "I didn't hear anything.");
    } else if (event.error === 'network') {
        setUIState(AppState.Idle, "Network error. Please check your connection.");
    } else {
        setUIState(AppState.Idle, "Sorry, there was a recognition error.");
    }
  };

  recognition.onresult = (event: SpeechRecognitionEvent) => {
    const transcript = event.results[0][0].transcript;
    sendChatMessage(transcript);
  };
}

/**
 * Toggles the listening state or interrupts speaking based on the current app state.
 */
function handleOrbClick() {
    switch (currentState) {
        case AppState.Idle:
            if (recognition) {
                try {
                    recognition.start();
                    setUIState(AppState.Listening);
                } catch(e) {
                    console.error("Could not start recognition:", e);
                    setUIState(AppState.Idle, "Could not start listening.");
                }
            }
            break;
        case AppState.Listening:
            if (recognition) {
                recognition.stop();
            }
            break;
        case AppState.Speaking:
            window.speechSynthesis.cancel();
            // The utterance onend event will handle setting state to Idle
            break;
        case AppState.Thinking:
            // Do nothing, orb is disabled and should not be clickable.
            break;
    }
}

/**
 * Toggles the voice output.
 */
function handleVoiceToggle() {
    isVoiceEnabled = !isVoiceEnabled;
    if (!isVoiceEnabled) {
        window.speechSynthesis.cancel(); // This will trigger the utterance's onend event
    }
    voiceOnIcon.style.display = isVoiceEnabled ? 'block' : 'none';
    voiceOffIcon.style.display = isVoiceEnabled ? 'none' : 'block';
    voiceToggle.setAttribute('aria-label', isVoiceEnabled ? 'Mute' : 'Unmute');
}

// --- Event Listeners ---
orb.addEventListener('click', handleOrbClick);
voiceToggle.addEventListener('click', handleVoiceToggle);


// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  initializeChat();
  initializeVoiceInput();
  setUIState(AppState.Idle);
});