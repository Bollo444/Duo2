// Generate PWA icons from SVG
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '../public');

// SVG source with proper dimensions
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#F43F5E"/>
      <stop offset="100%" style="stop-color:#EC4899"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="96" fill="url(#bg)"/>
  <g transform="translate(256, 256)">
    <!-- Two interlinked hearts -->
    <path d="M-30,-15 C-30,-30 -15,-35 0,-20 C15,-35 30,-30 30,-15 C30,5 0,30 0,30 C0,30 -30,5 -30,-15 Z" 
          fill="white" opacity="0.9" transform="translate(-32, -15) scale(2.2)"/>
    <path d="M-30,-15 C-30,-30 -15,-35 0,-20 C15,-35 30,-30 30,-15 C30,5 0,30 0,30 C0,30 -30,5 -30,-15 Z" 
          fill="white" transform="translate(32, 15) scale(2.2)"/>
  </g>
</svg>`;

// Maskable icon needs more padding (safe zone is 80% center)
const svgMaskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#F43F5E"/>
      <stop offset="100%" style="stop-color:#EC4899"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256, 256)">
    <!-- Hearts scaled down for maskable safe zone -->
    <path d="M-30,-15 C-30,-30 -15,-35 0,-20 C15,-35 30,-30 30,-15 C30,5 0,30 0,30 C0,30 -30,5 -30,-15 Z" 
          fill="white" opacity="0.9" transform="translate(-24, -12) scale(1.7)"/>
    <path d="M-30,-15 C-30,-30 -15,-35 0,-20 C15,-35 30,-30 30,-15 C30,5 0,30 0,30 C0,30 -30,5 -30,-15 Z" 
          fill="white" transform="translate(24, 12) scale(1.7)"/>
  </g>
</svg>`;

async function generateIcons() {
  try {
    // Generate 512x512
    await sharp(Buffer.from(svgContent))
      .resize(512, 512)
      .png()
      .toFile(join(publicDir, 'icon-512.png'));
    console.log('✓ Generated icon-512.png');

    // Generate 192x192
    await sharp(Buffer.from(svgContent))
      .resize(192, 192)
      .png()
      .toFile(join(publicDir, 'icon-192.png'));
    console.log('✓ Generated icon-192.png');

    // Generate maskable icon
    await sharp(Buffer.from(svgMaskable))
      .resize(512, 512)
      .png()
      .toFile(join(publicDir, 'icon-maskable.png'));
    console.log('✓ Generated icon-maskable.png');

    // Generate favicon
    await sharp(Buffer.from(svgContent))
      .resize(32, 32)
      .png()
      .toFile(join(publicDir, 'favicon.png'));
    console.log('✓ Generated favicon.png');

    console.log('\n✅ All icons generated successfully!');
  } catch (error) {
    console.error('Error generating icons:', error);
  }
}

generateIcons();
