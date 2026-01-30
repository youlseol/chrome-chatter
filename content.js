// Content Script - Page Context Extraction

/**
 * Extracts the main text content from the page
 */
function extractPageContent() {
  // Try to find main content areas
  const contentSelectors = [
    'main',
    'article',
    '[role="main"]',
    '.main-content',
    '.content',
    '.post-content',
    '.article-content',
    '#content',
    '#main',
  ];

  let mainContent = null;
  
  for (const selector of contentSelectors) {
    const element = document.querySelector(selector);
    if (element && element.innerText.trim().length > 100) {
      mainContent = element;
      break;
    }
  }

  // Fallback to body if no main content found
  if (!mainContent) {
    mainContent = document.body;
  }

  // Clone to manipulate without affecting the page
  const clone = mainContent.cloneNode(true);

  // Remove unwanted elements
  const unwantedSelectors = [
    'script',
    'style',
    'noscript',
    'iframe',
    'nav',
    'header',
    'footer',
    'aside',
    '.sidebar',
    '.navigation',
    '.menu',
    '.comments',
    '.advertisement',
    '.ad',
    '[role="navigation"]',
    '[role="banner"]',
    '[role="contentinfo"]',
  ];

  unwantedSelectors.forEach(selector => {
    clone.querySelectorAll(selector).forEach(el => el.remove());
  });

  // Extract and clean text
  let text = clone.innerText || clone.textContent || '';
  
  // Clean up the text
  text = text
    .replace(/\s+/g, ' ')  // Normalize whitespace
    .replace(/\n\s*\n/g, '\n\n')  // Reduce multiple newlines
    .trim();

  // Limit content length (approximately 10000 characters)
  const maxLength = 10000;
  if (text.length > maxLength) {
    text = text.substring(0, maxLength) + '...';
  }

  return text;
}

/**
 * Extracts metadata from the page
 */
function extractMetadata() {
  const metadata = {
    title: document.title || '',
    url: window.location.href,
    description: '',
    keywords: '',
    author: '',
    publishedDate: '',
  };

  // Get meta description
  const descMeta = document.querySelector('meta[name="description"]') ||
                   document.querySelector('meta[property="og:description"]');
  if (descMeta) {
    metadata.description = descMeta.getAttribute('content') || '';
  }

  // Get keywords
  const keywordsMeta = document.querySelector('meta[name="keywords"]');
  if (keywordsMeta) {
    metadata.keywords = keywordsMeta.getAttribute('content') || '';
  }

  // Get author
  const authorMeta = document.querySelector('meta[name="author"]') ||
                     document.querySelector('meta[property="article:author"]');
  if (authorMeta) {
    metadata.author = authorMeta.getAttribute('content') || '';
  }

  // Get published date
  const dateMeta = document.querySelector('meta[property="article:published_time"]') ||
                   document.querySelector('meta[name="date"]') ||
                   document.querySelector('time[datetime]');
  if (dateMeta) {
    metadata.publishedDate = dateMeta.getAttribute('datetime') || 
                             dateMeta.getAttribute('content') || '';
  }

  return metadata;
}

/**
 * Gets the full page context
 */
function getPageContext() {
  try {
    const metadata = extractMetadata();
    const content = extractPageContent();

    return {
      ...metadata,
      content,
      extractedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error extracting page context:', error);
    return null;
  }
}

// Listen for messages from the background script or side panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPageContext') {
    const context = getPageContext();
    sendResponse({ success: !!context, context });
  }
  return true; // Keep the message channel open for async response
});

// Notify that content script is loaded
console.log('[Page Context Chat] Content script loaded');
