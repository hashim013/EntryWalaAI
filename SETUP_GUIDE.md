# 🚀 EntryWala AI - Setup & API Configuration Guide

## Quick Start: Get Your APIs in 5 Minutes

### Step 1: Get Gemini API Key (FREE)
1. Go to **https://aistudio.google.com/app/apikey**
2. Click **"Create API key"** → Google Cloud
3. Copy the key (starts with `AIza...`)
4. You can generate up to **60 requests per minute** free

### Step 2: Get YouTube API Key (OPTIONAL - for video recommendations)
1. Go to **https://console.cloud.google.com**
2. Create a new project
3. Enable **YouTube Data API v3**
4. Go to **Credentials** → **Create Credentials** → **API Key**
5. Copy the key

### Step 3: Add Keys to Your App

#### Option A: Direct Encryption (Recommended for Security)
1. **Open** `index.html` in browser
2. Press **F12** (Developer Console)
3. Paste this command:
```javascript
window.encryptAndShow('AIzaSyYOUR_FULL_GEMINI_KEY_HERE')
```
4. **Copy** the encrypted output
5. Open `js/app.js` and find line ~36:
```javascript
const ENCRYPTED_GEMINI_KEYS = [
    'BB5IVwMyB2EBT2B8JGAGDzYFAT5HTiEDHztYbDwmFhhIWQcUdmMG',  // ← Replace this
];
```
6. **Paste** your encrypted key between the quotes
7. Repeat for YouTube key (find line ~38)

#### Option B: Manual Entry (First Time Only)
1. Leave `ENCRYPTED_GEMINI_KEYS` empty: `[]`
2. Open app in browser
3. App will prompt for API key
4. Enter your key (comma-separate for multiple)
5. It's saved locally in encrypted form

---

## 🔒 API Security Best Practices

### Restrict Your Keys in Google Cloud Console

**Gemini Key:**
- Go to **console.cloud.google.com** → **Credentials**
- Click your API key
- **Restrict** to "HTTP referrers (web sites)"
- Add your domain: `https://yourdomain.com`

**YouTube Key:**
- Same process as above
- Add your domain to referrers list

This prevents anyone from using your key on other websites.

---

## 📁 File Structure
```
EntryWala AI/
├── index.html          ← Main HTML file
├── css/
│   └── style.css      ← All styling (already modern!)
├── js/
│   └── app.js         ← Main JavaScript (this is what you updated)
├── images/
│   └── logo.png       ← Your app logo
└── SETUP_GUIDE.md     ← This file
```

---

## 🎯 Features Overview

| Feature | What It Does | Requires |
|---------|-------------|----------|
| **Concept Explainer** | AI explains any topic bilingual (Urdu/English) + video links | Gemini API |
| **MCQ Generator** | Creates original practice questions with difficulty levels | Gemini API |
| **Progress Tracker** | Shows your accuracy% in each subject | None (local) |
| **Roadmap** | Personalized study plans for target universities | Gemini API |
| **Mind Maps** | Visual concept maps using Mermaid | Gemini API |
| **Mock Tests** | Full simulated exams with timer | Gemini API |

---

## 🔧 Troubleshooting

### "API Error: No valid key configured"
→ Your key is missing or empty. Use the setup process above.

### "429 - Rate Limited"
→ You've hit Gemini's free tier limit (60 req/min). Wait 1-2 minutes and try again.
→ Or add more API keys to `ENCRYPTED_GEMINI_KEYS` array (rotate between them)

### Videos not showing
→ YouTube API key not configured. See Step 2 above.

### Dark mode not working
→ Click the moon icon (☀️/🌙) in top-right corner

### Chat history disappears
→ Clear browser cache or localStorage is disabled. Check browser settings.

---

## 💡 Pro Tips

1. **Multiple Keys**: Add 3-4 Gemini keys to the array for redundancy
2. **Custom Domain**: Deploy to your own domain for better security
3. **Key Rotation**: Change your keys every month for security
4. **Monitor Usage**: Check `console.cloud.google.com` → Quotas to see your API usage

---

## 🚀 Deployment

### Deploy to GitHub Pages (FREE)
1. Create GitHub repo: `your-username/entrywala-ai`
2. Push files to main branch
3. Go to Settings → Pages → Select "main branch"
4. Your app is live at: `https://your-username.github.io/entrywala-ai`

### Deploy to Netlify (FREE)
1. Drag & drop your folder to **netlify.com/drop**
2. Auto-deployed! Share the link.

### Deploy to Vercel (FREE)
1. Push to GitHub
2. Connect to Vercel.com
3. Auto-deployed on every push!

---

## 📞 Support

- **Gemini API Docs**: https://ai.google.dev/
- **YouTube API Docs**: https://developers.google.com/youtube/v3
- **Need Help?**: Check the console (F12) for error messages

---

**Last Updated**: May 2026  
**Version**: 2.0 - Modern & Secure
