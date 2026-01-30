/**
 * Local Proxy Server for Page Context Chat Extension
 * Integrates with GitHub Copilot SDK for AI-powered conversations
 */

import express from 'express';
import cors from 'cors';
import { CopilotClient } from '@github/copilot-sdk';

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_MODEL = process.env.COPILOT_MODEL || 'gpt-5.2-codex';

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Store for conversation sessions
const sessions = new Map();

// Copilot client instance
let copilotClient = null;

/**
 * Initialize Copilot SDK client
 */
async function initCopilotClient() {
  try {
    copilotClient = new CopilotClient();
    await copilotClient.start();
    console.log('✓ Copilot SDK initialized successfully');
    return true;
  } catch (error) {
    console.error('✗ Failed to initialize Copilot SDK:', error.message);
    console.log('  Make sure Copilot CLI is installed and you are authenticated.');
    console.log('  Run: copilot auth login');
    return false;
  }
}

/**
 * Build system prompt with page context
 */
function buildSystemPrompt(context) {
  let systemPrompt = `You are a helpful AI assistant that helps users understand and interact with web page content. 
You provide clear, concise, and accurate responses in Korean unless otherwise specified.
Be conversational but informative.`;

  if (context) {
    systemPrompt += `

## Current Page Context

**Title:** ${context.title || 'Unknown'}
**URL:** ${context.url || 'Unknown'}
${context.description ? `**Description:** ${context.description}` : ''}
${context.author ? `**Author:** ${context.author}` : ''}
${context.publishedDate ? `**Published:** ${context.publishedDate}` : ''}

**Page Content:**
${context.content || 'No content available'}

---

Use the above page context to answer the user's questions. When summarizing or discussing the page, refer to specific details from the content.`;
  }

  return systemPrompt;
}

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    copilotReady: copilotClient !== null,
    timestamp: new Date().toISOString(),
  });
});

/**
 * Regular chat endpoint
 */
app.post('/chat', async (req, res) => {
  try {
    const { message, context, sessionId = 'default' } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    if (!copilotClient) {
      return res.status(503).json({ 
        error: 'Copilot SDK not initialized. Make sure Copilot CLI is running.', 
      });
    }

    // Get or create session
    let session = sessions.get(sessionId);
    if (!session) {
      session = await copilotClient.createSession({
        model: DEFAULT_MODEL,
        systemMessage: { content: buildSystemPrompt(context) },
      });
      sessions.set(sessionId, session);
    }

    // Send message and wait for response
    const response = await session.sendAndWait({ prompt: message });
    
    res.json({
      response: response?.data?.content || 'No response received',
      sessionId,
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ 
      error: 'Failed to process message',
      details: error.message,
    });
  }
});

/**
 * Streaming chat endpoint
 */
app.post('/chat/stream', async (req, res) => {
  try {
    const { message, context, sessionId = 'default' } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    if (!copilotClient) {
      return res.status(503).json({ 
        error: 'Copilot SDK not initialized. Make sure Copilot CLI is running.', 
      });
    }

    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    // Get or create session with streaming enabled
    let session = sessions.get(sessionId);
    if (!session) {
      session = await copilotClient.createSession({
        model: DEFAULT_MODEL,
        systemMessage: { content: buildSystemPrompt(context) },
        streaming: true,
      });
      sessions.set(sessionId, session);
    }

    // Set up event listeners for streaming
    const unsubscribeDelta = session.on('assistant.message_delta', (event) => {
      if (event.data?.deltaContent) {
        res.write(`data: ${JSON.stringify({ content: event.data.deltaContent })}\n\n`);
      }
    });

    const unsubscribeIdle = session.on('session.idle', () => {
      res.write('data: [DONE]\n\n');
      res.end();
      unsubscribeDelta();
      unsubscribeIdle();
    });

    // Send the message
    await session.send({ prompt: message });

  } catch (error) {
    console.error('Stream error:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    } else {
      res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
      res.end();
    }
  }
});

/**
 * Clear session endpoint
 */
app.delete('/session/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  
  if (sessions.has(sessionId)) {
    sessions.delete(sessionId);
    res.json({ success: true, message: 'Session cleared' });
  } else {
    res.status(404).json({ error: 'Session not found' });
  }
});

/**
 * List available models endpoint
 */
app.get('/models', async (req, res) => {
  try {
    if (!copilotClient) {
      return res.status(503).json({ error: 'Copilot SDK not initialized' });
    }
    
    const models = await copilotClient.listModels();
    res.json({ models });
  } catch (error) {
    console.error('Models error:', error);
    res.status(500).json({ error: 'Failed to list models' });
  }
});

// Start server
async function start() {
  console.log('\n🚀 Page Context Chat Server\n');
  
  // Initialize Copilot
  await initCopilotClient();
  
  app.listen(PORT, () => {
    console.log(`\n✓ Server running at http://localhost:${PORT}`);
    console.log('\nEndpoints:');
    console.log('  GET  /health       - Health check');
    console.log('  POST /chat         - Send a message');
    console.log('  POST /chat/stream  - Send a message (streaming)');
    console.log('  GET  /models       - List available models');
    console.log('\nPress Ctrl+C to stop\n');
  });
}

start().catch(console.error);
