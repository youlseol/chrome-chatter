// Side Panel JavaScript - Chat UI Logic

class ChatApp {
  constructor() {
    this.messages = [];
    this.pageContext = null;
    this.isConnected = false;
    this.serverUrl = 'http://localhost:3000';
    this.autoContext = true;
    this.streamResponse = true;
    this.currentTabId = null;
    this.tabSessions = new Map(); // Store messages per tab
    
    this.init();
  }

  async init() {
    this.cacheElements();
    this.setupEventListeners();
    await this.loadSettings();
    await this.checkConnection();
    await this.initCurrentTab();
  }

  cacheElements() {
    this.elements = {
      messagesContainer: document.getElementById('messagesContainer'),
      messageInput: document.getElementById('messageInput'),
      sendBtn: document.getElementById('sendBtn'),
      settingsBtn: document.getElementById('settingsBtn'),
      settingsModal: document.getElementById('settingsModal'),
      closeSettingsBtn: document.getElementById('closeSettingsBtn'),
      saveSettingsBtn: document.getElementById('saveSettingsBtn'),
      serverUrlInput: document.getElementById('serverUrl'),
      autoContextCheckbox: document.getElementById('autoContext'),
      streamResponseCheckbox: document.getElementById('streamResponse'),
      connectionStatus: document.getElementById('connectionStatus'),
      pageTitle: document.getElementById('pageTitle'),
      refreshContextBtn: document.getElementById('refreshContextBtn'),
      clearSessionBtn: document.getElementById('clearSessionBtn'),
      quickActions: document.getElementById('quickActions'),
    };
  }

  setupEventListeners() {
    // Send message
    this.elements.sendBtn.addEventListener('click', () => this.sendMessage());
    this.elements.messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });

    // Auto-resize textarea
    this.elements.messageInput.addEventListener('input', () => {
      this.updateSendButtonState();
      this.autoResizeTextarea();
    });

    // Settings modal
    this.elements.settingsBtn.addEventListener('click', () => this.openSettings());
    this.elements.closeSettingsBtn.addEventListener('click', () => this.closeSettings());
    this.elements.saveSettingsBtn.addEventListener('click', () => this.saveSettings());
    this.elements.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.elements.settingsModal) {
        this.closeSettings();
      }
    });

    // Refresh context
    this.elements.refreshContextBtn.addEventListener('click', () => this.refreshPageContext());
    
    // Clear current tab's session
    this.elements.clearSessionBtn.addEventListener('click', () => this.clearCurrentSession());

    // Quick actions
    this.elements.quickActions.addEventListener('click', (e) => {
      if (e.target.classList.contains('quick-action-btn')) {
        this.handleQuickAction(e.target.dataset.action);
      }
    });

    // Auto-refresh context when tab changes (same window only)
    chrome.tabs.onActivated.addListener(async (activeInfo) => {
      // Check if this is the current window
      const currentWindow = await chrome.windows.getCurrent();
      if (activeInfo.windowId === currentWindow.id) {
        console.log('[Page Context Chat] Tab activated, switching session...');
        // Switch to the new tab's session
        await this.switchToTab(activeInfo.tabId);
      }
    });

    // Auto-refresh context when tab URL changes (same window only)
    chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' && tab.active) {
        const currentWindow = await chrome.windows.getCurrent();
        if (tab.windowId === currentWindow.id) {
          console.log('[Page Context Chat] Tab updated, refreshing context...');
          setTimeout(() => this.refreshPageContext(), 150);
        }
      }
    });

    // Also listen for window focus changes
    chrome.windows.onFocusChanged.addListener(async (windowId) => {
      if (windowId !== chrome.windows.WINDOW_ID_NONE) {
        console.log('[Page Context Chat] Window focus changed...');
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id !== this.currentTabId) {
          await this.switchToTab(tab.id);
        }
      }
    });

    // Clean up closed tabs
    chrome.tabs.onRemoved.addListener((tabId) => {
      if (this.tabSessions.has(tabId)) {
        console.log('[Page Context Chat] Tab closed, removing session:', tabId);
        this.tabSessions.delete(tabId);
        this.saveTabSessions();
      }
    });
  }

  /**
   * Initialize with current tab
   */
  async initCurrentTab() {
    try {
      // Load saved sessions from storage
      await this.loadTabSessions();
      
      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        await this.switchToTab(tab.id);
      }
    } catch (error) {
      console.error('[Page Context Chat] Failed to init current tab:', error);
    }
  }

  /**
   * Switch to a specific tab's session
   */
  async switchToTab(tabId) {
    console.log('[Page Context Chat] Switching to tab:', tabId);
    
    // Save current tab's messages before switching
    if (this.currentTabId && this.messages.length > 0) {
      this.tabSessions.set(this.currentTabId, [...this.messages]);
      await this.saveTabSessions();
    }
    
    // Update current tab
    this.currentTabId = tabId;
    
    // Load messages for the new tab
    if (this.tabSessions.has(tabId)) {
      this.messages = [...this.tabSessions.get(tabId)];
    } else {
      this.messages = [];
    }
    
    // Update UI
    this.renderMessages();
    await this.refreshPageContext();
  }

  /**
   * Render all messages for current session
   */
  renderMessages() {
    // Clear current messages
    this.elements.messagesContainer.innerHTML = '';
    
    if (this.messages.length === 0) {
      // Show welcome message
      this.elements.messagesContainer.innerHTML = `
        <div class="welcome-message">
          <h2>👋 안녕하세요!</h2>
          <p>현재 페이지에 대해 질문하거나 아래 빠른 작업을 사용해보세요.</p>
        </div>
      `;
    } else {
      // Render all messages
      this.messages.forEach(msg => {
        const messageEl = this.createMessageElement(msg.role, msg.content);
        this.elements.messagesContainer.appendChild(messageEl);
      });
    }
    
    this.scrollToBottom();
  }

  /**
   * Clear current tab's chat session
   */
  async clearCurrentSession() {
    if (!this.currentTabId) return;
    
    console.log('[Page Context Chat] Clearing session for tab:', this.currentTabId);
    
    // Clear messages
    this.messages = [];
    this.tabSessions.delete(this.currentTabId);
    await this.saveTabSessions();
    
    // Clear server-side session
    try {
      await fetch(`${this.serverUrl}/session/tab-${this.currentTabId}`, {
        method: 'DELETE',
      });
    } catch (error) {
      console.log('[Page Context Chat] Could not clear server session:', error.message);
    }
    
    // Update UI
    this.renderMessages();
  }

  /**
   * Save tab sessions to storage
   */
  async saveTabSessions() {
    try {
      const sessionsObj = {};
      this.tabSessions.forEach((messages, tabId) => {
        sessionsObj[tabId] = messages;
      });
      await chrome.storage.local.set({ tabSessions: sessionsObj });
    } catch (error) {
      console.error('[Page Context Chat] Failed to save sessions:', error);
    }
  }

  /**
   * Load tab sessions from storage
   */
  async loadTabSessions() {
    try {
      const result = await chrome.storage.local.get(['tabSessions']);
      if (result.tabSessions) {
        Object.entries(result.tabSessions).forEach(([tabId, messages]) => {
          this.tabSessions.set(parseInt(tabId), messages);
        });
      }
    } catch (error) {
      console.error('[Page Context Chat] Failed to load sessions:', error);
    }
  }

  async loadSettings() {
    try {
      const result = await chrome.storage.local.get(['serverUrl', 'autoContext', 'streamResponse']);
      if (result.serverUrl) this.serverUrl = result.serverUrl;
      if (result.autoContext !== undefined) this.autoContext = result.autoContext;
      if (result.streamResponse !== undefined) this.streamResponse = result.streamResponse;
      
      this.elements.serverUrlInput.value = this.serverUrl;
      this.elements.autoContextCheckbox.checked = this.autoContext;
      this.elements.streamResponseCheckbox.checked = this.streamResponse;
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  async saveSettings() {
    this.serverUrl = this.elements.serverUrlInput.value;
    this.autoContext = this.elements.autoContextCheckbox.checked;
    this.streamResponse = this.elements.streamResponseCheckbox.checked;

    try {
      await chrome.storage.local.set({
        serverUrl: this.serverUrl,
        autoContext: this.autoContext,
        streamResponse: this.streamResponse,
      });
      this.closeSettings();
      await this.checkConnection();
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  }

  openSettings() {
    this.elements.settingsModal.classList.add('active');
  }

  closeSettings() {
    this.elements.settingsModal.classList.remove('active');
  }

  async checkConnection() {
    const statusDot = this.elements.connectionStatus.querySelector('.status-dot');
    const statusText = this.elements.connectionStatus.querySelector('.status-text');

    try {
      const response = await fetch(`${this.serverUrl}/health`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        this.isConnected = true;
        statusDot.className = 'status-dot connected';
        statusText.textContent = 'Connected';
      } else {
        throw new Error('Server not responding');
      }
    } catch (error) {
      this.isConnected = false;
      statusDot.className = 'status-dot error';
      statusText.textContent = 'Disconnected - Start the server';
    }
  }

  async refreshPageContext() {
    console.log('[Page Context Chat] Refreshing page context...');
    
    try {
      // Get the active tab in the current window
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab || !tab.id) {
        console.log('[Page Context Chat] No active tab found');
        this.updateContextDisplay(null);
        return;
      }

      console.log('[Page Context Chat] Active tab:', tab.url);

      // Check if the URL is accessible (not chrome://, file://, etc.)
      if (!tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || 
          tab.url.startsWith('edge://') || tab.url.startsWith('about:') || tab.url.startsWith('file://')) {
        console.log('[Page Context Chat] Cannot access special page:', tab.url);
        this.pageContext = null;
        this.updateContextDisplay(null, 'Special page - no access');
        return;
      }

      // Try to inject content script first (in case it's not loaded)
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['content.js'],
        });
        console.log('[Page Context Chat] Content script injected');
      } catch (injectError) {
        // Script might already be injected, continue anyway
        console.log('[Page Context Chat] Script injection note:', injectError.message);
      }

      // Delay to ensure script is ready
      await new Promise(resolve => setTimeout(resolve, 200));

      // Request page context from content script with timeout
      const response = await Promise.race([
        chrome.tabs.sendMessage(tab.id, { action: 'getPageContext' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 3000)),
      ]);
      
      if (response && response.success) {
        console.log('[Page Context Chat] Context received:', response.context?.title);
        this.pageContext = response.context;
        this.updateContextDisplay(this.pageContext);
      } else {
        console.log('[Page Context Chat] No context in response');
        this.pageContext = null;
        this.updateContextDisplay(null);
      }
    } catch (error) {
      console.error('[Page Context Chat] Failed to get page context:', error.message);
      
      // Try fallback: get basic info from tab
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.title && tab.url && !tab.url.startsWith('chrome')) {
          console.log('[Page Context Chat] Using fallback context');
          this.pageContext = {
            title: tab.title,
            url: tab.url,
            content: '',
            description: '',
          };
          this.updateContextDisplay(this.pageContext, 'Limited context');
          return;
        }
      } catch (fallbackError) {
        console.error('[Page Context Chat] Fallback also failed:', fallbackError);
      }
      
      this.pageContext = null;
      this.updateContextDisplay(null);
    }
  }

  updateContextDisplay(context, subtitle = null) {
    if (context && context.title) {
      this.elements.pageTitle.textContent = subtitle ? `${context.title} (${subtitle})` : context.title;
      this.elements.pageTitle.title = context.url;
    } else {
      this.elements.pageTitle.textContent = subtitle || 'No page context available';
      this.elements.pageTitle.title = '';
    }
  }

  updateSendButtonState() {
    const hasText = this.elements.messageInput.value.trim().length > 0;
    this.elements.sendBtn.disabled = !hasText;
  }

  autoResizeTextarea() {
    const textarea = this.elements.messageInput;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  }

  handleQuickAction(action) {
    const prompts = {
      summarize: '이 페이지의 내용을 요약해주세요.',
      keypoints: '이 페이지의 핵심 포인트를 정리해주세요.',
      translate: '이 페이지의 주요 내용을 영어로 번역해주세요.',
    };

    const prompt = prompts[action];
    if (prompt) {
      this.elements.messageInput.value = prompt;
      this.updateSendButtonState();
      this.sendMessage();
    }
  }

  async sendMessage() {
    const text = this.elements.messageInput.value.trim();
    if (!text) return;

    // Clear input
    this.elements.messageInput.value = '';
    this.updateSendButtonState();
    this.autoResizeTextarea();

    // Clear welcome message if present
    const welcomeMessage = this.elements.messagesContainer.querySelector('.welcome-message');
    if (welcomeMessage) {
      welcomeMessage.remove();
    }

    // Add user message
    this.addMessage('user', text);

    // Add typing indicator
    const typingIndicator = this.addTypingIndicator();

    try {
      // Prepare request with tab-specific sessionId
      const requestBody = {
        message: text,
        sessionId: `tab-${this.currentTabId}`,
        history: this.messages.slice(0, -1), // Exclude current message
      };

      // Include page context if enabled
      if (this.autoContext && this.pageContext) {
        requestBody.context = this.pageContext;
      }

      if (this.streamResponse) {
        await this.sendStreamingRequest(requestBody, typingIndicator);
      } else {
        await this.sendRegularRequest(requestBody, typingIndicator);
      }
      
      // Save session after receiving response
      this.tabSessions.set(this.currentTabId, [...this.messages]);
      await this.saveTabSessions();
      
    } catch (error) {
      console.error('Failed to send message:', error);
      typingIndicator.remove();
      this.addMessage('assistant', `오류가 발생했습니다: ${error.message}\n\n서버가 실행 중인지 확인해주세요.`);
    }
  }

  async sendRegularRequest(requestBody, typingIndicator) {
    const response = await fetch(`${this.serverUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    typingIndicator.remove();

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    this.addMessage('assistant', data.response);
  }

  async sendStreamingRequest(requestBody, typingIndicator) {
    const response = await fetch(`${this.serverUrl}/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      typingIndicator.remove();
      throw new Error(`HTTP ${response.status}`);
    }

    typingIndicator.remove();

    // Create assistant message element for streaming
    const messageEl = this.createMessageElement('assistant', '');
    this.elements.messagesContainer.appendChild(messageEl);
    const contentEl = messageEl.querySelector('.message-content');

    let fullText = '';

    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') break;
          
          try {
            const parsed = JSON.parse(data);
            if (parsed.content) {
              fullText += parsed.content;
              contentEl.textContent = fullText;
              this.scrollToBottom();
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    // Store the complete message
    this.messages.push({ role: 'assistant', content: fullText });
  }

  addMessage(role, content) {
    this.messages.push({ role, content });
    const messageEl = this.createMessageElement(role, content);
    this.elements.messagesContainer.appendChild(messageEl);
    this.scrollToBottom();
  }

  createMessageElement(role, content) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.textContent = content;

    bubbleDiv.appendChild(contentDiv);
    messageDiv.appendChild(bubbleDiv);

    return messageDiv;
  }

  addTypingIndicator() {
    const indicatorDiv = document.createElement('div');
    indicatorDiv.className = 'message assistant';
    indicatorDiv.innerHTML = `
      <div class="message-bubble">
        <div class="typing-indicator">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    `;
    this.elements.messagesContainer.appendChild(indicatorDiv);
    this.scrollToBottom();
    return indicatorDiv;
  }

  scrollToBottom() {
    this.elements.messagesContainer.scrollTop = this.elements.messagesContainer.scrollHeight;
  }
}

// Initialize the app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new ChatApp();
});
