# Environment Setup for Visitor Counter

## Overview
The visitor counter uses **Upstash Redis** (the successor to Vercel KV) to track page visits. You need to set up a Redis database and configure environment variables.

## Step-by-Step Setup

### 1. Create Upstash Redis Database

1. Go to [https://console.upstash.com/](https://console.upstash.com/)
2. Sign up or log in with your account
3. Click **"Create Database"** button
4. Choose your preferred region (e.g., `US-East-1`)
5. Give it a name (e.g., `kafka-learning-db`)
6. Click **"Create"**

### 2. Get Your Credentials

After creating the database, you'll see a dashboard with connection details. Look for:

- **UPSTASH_REDIS_REST_URL** - This is the REST endpoint URL
- **UPSTASH_REDIS_REST_TOKEN** - This is your authentication token

Example format:
```
UPSTASH_REDIS_REST_URL=https://dazzling-narwhal-12345.upstash.io
UPSTASH_REDIS_REST_TOKEN=AbCdEfGhIjKlMnOpQrStUvWxYz1234567890
```

### 3. Local Development Setup

Create a `.env.local` file in the project root:

```bash
# .env.local (Never commit this file!)
UPSTASH_REDIS_REST_URL=https://your-namespace.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_token_here
```

Replace with your actual values from step 2.

### 4. Vercel Deployment Setup

**Option A: Using Vercel Dashboard (Recommended)**

1. Go to [vercel.com](https://vercel.com) and select your project
2. Go to **Settings** → **Environment Variables**
3. Add two new environment variables:
   - **Name**: `UPSTASH_REDIS_REST_URL`
     **Value**: `https://your-namespace.upstash.io`
   - **Name**: `UPSTASH_REDIS_REST_TOKEN`
     **Value**: `your_token_here`
4. Select environments: **Production**, **Preview**, **Development**
5. Click **Save**
6. Trigger a new deployment

**Option B: Using Vercel CLI**

```bash
npm install -g vercel
vercel env add UPSTASH_REDIS_REST_URL
# Paste: https://your-namespace.upstash.io

vercel env add UPSTASH_REDIS_REST_TOKEN
# Paste: your_token_here

vercel deploy --prod
```

## Environment Variable Reference

| Variable | Description | Example |
|----------|-------------|---------|
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST endpoint | `https://dazzling-narwhal-12345.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis authentication token | `AbCdEfGhIjKlMnOpQrStUvWxYz1234567890` |

## Finding Your Credentials Again

If you need to find your credentials again:

1. Go to [https://console.upstash.com/](https://console.upstash.com/)
2. Click on your database name
3. Scroll to **"REST API"** section
4. Copy the **URL** and **Token**

## Testing Locally

After setting up `.env.local`:

```bash
npm run dev
```

Visit `http://localhost:3000` and scroll to the bottom. You should see:
- "X visitors exploring Kafka"
- A pulsing blue indicator

Refresh the page a few times and the counter should increase.

## Troubleshooting

### Counter not increasing
- Check that `.env.local` file exists and has correct values
- Verify the token has not expired
- Check browser console for errors (F12 → Console tab)

### "Failed to fetch visitor count"
- Ensure Upstash Redis URL is accessible
- Verify token is correct (no extra spaces)
- Check network tab in browser developer tools

### Production shows 0 visitors
- Verify environment variables are added in Vercel dashboard
- Ensure you deployed AFTER adding environment variables
- Check Vercel function logs in Vercel dashboard

## Security Notes

⚠️ **Important**:
- Never commit `.env.local` to Git (it's in `.gitignore`)
- Keep your Redis token private
- Use Vercel's protected environment variables
- Rotate token if you suspect it's been exposed

## Resources

- [Upstash Documentation](https://upstash.com/docs)
- [Vercel Environment Variables](https://vercel.com/docs/environment-variables)
- [Upstash Redis REST API](https://upstash.com/docs/redis/features/restapi)
