/**
 * Capture the running DuoConnect UI for README assets.
 *
 * Usage:
 *   node scripts/screenshot-hero.mjs [url]
 *
 * The app must already be running (default: http://localhost:3000).
 * The script captures the real rendered UI, saves the first frame as the
 * static social-preview fallback, and encodes an animated GIF with ffmpeg.
 * Puppeteer's bundled browser is preferred; system Chrome is supported too.
 */
import puppeteer from 'puppeteer';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

const url = process.argv[2] || 'http://localhost:3000';
const publicDir = path.resolve('public');
const pngFile = path.join(publicDir, 'hero.png');
const gifFile = path.join(publicDir, 'hero.gif');
const frameRate = 8;
const frameCount = 32;

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

function findSystemChrome() {
  return CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
}

function findFfmpeg() {
  const candidates = [
    process.env.FFMPEG_PATH,
    'ffmpeg',
    'C:\\ffmpeg\\bin\\ffmpeg.exe',
    'C:\\Users\\Amari\\AppData\\Local\\Microsoft\\WinGet\\Links\\ffmpeg.exe',
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['-version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error('ffmpeg was not found. Install ffmpeg or set FFMPEG_PATH.');
}

function encodeGif(ffmpeg, framesDir) {
  const framePattern = path.join(framesDir, 'frame-%03d.png');
  const palettePath = path.join(framesDir, 'palette.png');
  const filter = [
    '[0:v]scale=800:-1:flags=lanczos,split[s0][s1]',
    '[s0]palettegen=max_colors=128:stats_mode=diff[p]',
    '[s1][p]paletteuse=dither=bayer:diff_mode=rectangle[v]',
  ].join(';');

  execFileSync(ffmpeg, [
    '-hide_banner',
    '-loglevel', 'error',
    '-y',
    '-framerate', String(frameRate),
    '-i', framePattern,
    '-filter_complex', filter,
    '-map', '[v]',
    '-loop', '0',
    gifFile,
  ], { stdio: 'inherit' });

  // ffmpeg creates the palette in-filter; this keeps the temp-dir cleanup
  // explicit if the command is changed to a two-pass encoder later.
  if (fs.existsSync(palettePath)) fs.rmSync(palettePath, { force: true });
}

async function launchBrowser() {
  try {
    return await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--force-device-scale-factor=1'],
    });
  } catch (error) {
    const executablePath = findSystemChrome();
    if (!executablePath) throw error;
    return puppeteer.launch({
      headless: true,
      executablePath,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--force-device-scale-factor=1'],
    });
  }
}

async function main() {
  const consoleLogs = [];
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'duoconnect-hero-'));
  let browser;

  try {
    fs.mkdirSync(publicDir, { recursive: true });
    const ffmpeg = findFfmpeg();
    browser = await launchBrowser();

    const page = await browser.newPage();
    // A wide, README-friendly canvas shows the UI while leaving room for the
    // cosmic background and keeps the final GIF lightweight.
    await page.setViewport({ width: 1024, height: 768, deviceScaleFactor: 1 });
    page.on('console', (message) => consoleLogs.push(`${message.type()}: ${message.text()}`));
    page.on('pageerror', (error) => consoleLogs.push(`pageerror: ${error.message}`));

    console.log(`[hero] navigating to ${url}`);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30_000 });
    await new Promise((resolve) => setTimeout(resolve, 1_500));

    const title = await page.title();
    console.log(`[hero] page title: ${title}`);

    for (let frame = 0; frame < frameCount; frame += 1) {
      // Sweep the pointer across the card so TiltCard contributes a subtle,
      // real interaction to the animation instead of a static screen recording.
      const progress = frame / (frameCount - 1);
      const x = 300 + Math.sin(progress * Math.PI * 2) * 210;
      const y = 330 + Math.cos(progress * Math.PI * 2) * 95;
      await page.mouse.move(x, y, { steps: 2 });
      await new Promise((resolve) => setTimeout(resolve, 1000 / frameRate));

      const framePath = path.join(framesDir, `frame-${String(frame + 1).padStart(3, '0')}.png`);
      await page.screenshot({ path: framePath, fullPage: true });
      if (frame === 0) fs.copyFileSync(framePath, pngFile);
    }

    encodeGif(ffmpeg, framesDir);

    const pngBytes = fs.statSync(pngFile).size;
    const gifBytes = fs.statSync(gifFile).size;
    console.log(`[hero] saved ${pngFile} (${pngBytes} bytes)`);
    console.log(`[hero] saved ${gifFile} (${gifBytes} bytes, ${frameCount} frames at ${frameRate} fps)`);

    const interesting = consoleLogs
      .filter((line) => !line.includes('Download the React DevTools') && !line.includes('favicon'))
      .slice(0, 8);
    if (interesting.length) console.log(`[hero] console/errors:\n  ${interesting.join('\n  ')}`);
  } catch (error) {
    console.error(`[hero] FAILED: ${error.message}`);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.rmSync(framesDir, { recursive: true, force: true });
  }
}

main();
