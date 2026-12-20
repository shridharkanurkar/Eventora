# Eventora

## Getting started

1. Copy `server/.env.example` to `server/.env` and fill in the required values.
2. From the project root, install all dependencies:

   ```sh
   npm run install:all
   ```

3. Start the server and client together:

   ```sh
   npm run dev
   ```

The client runs through Vite, and the server runs with nodemon. Keep real environment files and credentials out of Git; `.env` files and `node_modules` are ignored.