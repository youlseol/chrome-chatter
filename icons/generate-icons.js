/**
 * Icon Generator Script
 * Converts SVG to PNG icons of various sizes
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Icon sizes needed for Chrome extension
const sizes = [16, 48, 128];

// Simple SVG to create directly as data URL for PNG generation
function createIconSVG(size) {
  const scale = size / 128;
  return `<svg width="${size}" height="${size}" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#6366f1;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#8b5cf6;stop-opacity:1" />
    </linearGradient>
    <linearGradient id="bubbleGradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#ffffff;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#e0e7ff;stop-opacity:1" />
    </linearGradient>
  </defs>
  <circle cx="64" cy="64" r="60" fill="url(#bgGradient)"/>
  <path d="M32 45C32 38.373 37.373 33 44 33H84C90.627 33 96 38.373 96 45V70C96 76.627 90.627 82 84 82H56L42 94V82H44C37.373 82 32 76.627 32 70V45Z" fill="url(#bubbleGradient)"/>
  <rect x="48" y="43" width="32" height="8" rx="2" fill="#6366f1" opacity="0.7"/>
  <rect x="48" y="55" width="24" height="6" rx="2" fill="#6366f1" opacity="0.5"/>
  <rect x="48" y="65" width="28" height="6" rx="2" fill="#6366f1" opacity="0.3"/>
  <circle cx="90" cy="38" r="10" fill="#fbbf24"/>
  <path d="M90 32L91.5 36.5L96 38L91.5 39.5L90 44L88.5 39.5L84 38L88.5 36.5L90 32Z" fill="white"/>
</svg>`;
}

async function generateIcons() {
  try {
    // Try to use sharp if available
    const sharp = (await import('sharp')).default;
    
    for (const size of sizes) {
      const svgContent = createIconSVG(size);
      const outputPath = path.join(__dirname, `icon${size}.png`);
      
      await sharp(Buffer.from(svgContent))
        .resize(size, size)
        .png()
        .toFile(outputPath);
      
      console.log(`✓ Generated icon${size}.png`);
    }
    
    console.log('\n✓ All icons generated successfully!');
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') {
      console.log('Sharp not installed. Installing...');
      const { execSync } = await import('child_process');
      execSync('npm install sharp --save-dev', { stdio: 'inherit' });
      console.log('Please run this script again.');
    } else {
      console.error('Error generating icons:', error);
    }
  }
}

generateIcons();
