# CyberReset Vercel App

This package is ready for Vercel deployment.

## 1) Local test
```bash
npm install
npm run dev
```

## 2) Vercel deploy
Create a GitHub repo, upload these files, then import that repo into Vercel.

You can also deploy by CLI:
```bash
npm i -g vercel
vercel
vercel --prod
```

## 3) Supabase
Create a Supabase project, run `supabase-schema.sql`, then add:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

to your Vercel environment variables.

## 4) Domain
Add your custom domain in Vercel project settings, then follow the DNS values Vercel shows for your registrar.

## 5) Tracking examples
- `?source=rsac&company=crowdstrike&kit=kit123`
- `?source=blackhat&event=blackhat&company=sentinelone`
