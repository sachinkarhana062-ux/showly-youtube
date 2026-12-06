# Contributing to Showly for YouTube

Contributions are welcome! Here is how to get started locally:

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/sachinkarhana062-ux/showly-youtube.git
   cd showly-youtube
   npm install
   ```
2. Copy `.env.local.example` to `.env.local` and fill in your Firebase Web App credentials (Authentication + Cloud Firestore enabled).
3. Run the development server and checks before opening a pull request:
   ```bash
   npm run dev
   npm run lint
   npx tsc --noEmit
   npm run build
   ```
4. Please keep `firestore.rules` strict (owner-scoped private notes, ratings, and watch logs) and avoid committing secrets or `.env.local`.
