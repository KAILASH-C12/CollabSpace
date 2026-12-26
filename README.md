# HangClub

HangClub is a real-time team collaboration app for workspace conversations, file sharing, and voice calls. It combines a React chat client with a JWT-protected Express and Socket.IO server, MongoDB persistence, and optional private Cloudinary media storage. The public source repository retains its original CollabSpace URL.

**Public repository:** [github.com/KAILASH-C12/CollabSpace](https://github.com/KAILASH-C12/CollabSpace)  
**Live demo:** Not deployed yet. Deployment instructions are below.

## Features

- Account registration and login with bcrypt password hashing and JWT authentication
- Workspaces, member roles, public channels, and owner-controlled private channels
- Persistent channel history with real-time message create, edit, and delete
- Typing indicators and online presence that account for multiple tabs
- Shareable workspace invitations
- Emoji and sticker messages
- Image, file, video, drawing, and voice-note attachments
- Voice-note recording with playback preview and retry/discard controls
- One-to-one WebRTC voice calls
- Responsive desktop and mobile layouts
- Optional Cloudinary storage for private production media; local disk storage for development

## Demo walkthrough

There is no hosted demo yet. To see the main collaboration flow locally:

1. Start the app and register two accounts.
2. Create a workspace and channel, then share the workspace invite with the second account.
3. Sign in as both users to demonstrate live messages, typing/presence, and message edits.
4. Try a file or voice-note attachment and start a one-to-one voice call.

## Technology

- **Client:** React, Vite, React Router, Axios, Zustand, Socket.IO Client
- **Typography:** Manrope, served by Google Fonts with local system-font fallbacks
- **Server:** Node.js, Express, Mongoose, Socket.IO
- **Database:** MongoDB Atlas or a local MongoDB deployment
- **Media:** Cloudinary (optional in development; recommended for production)
- **Security:** bcrypt, JWT, Helmet, CORS allowlist, Zod, express-rate-limit
- **Calls:** WebRTC with Socket.IO signaling

## Architecture

The Vercel-hosted client communicates with a persistent Node server over HTTPS for REST and Socket.IO. The API authorizes workspace/channel access before reading or changing MongoDB data and before serving private uploaded media.

```mermaid
flowchart LR
  Browser[React and Vite client] -->|HTTPS REST with JWT| API[Express API and Socket.IO]
  Browser <-->|Socket.IO with JWT| API
  API <-->|Mongoose| DB[(MongoDB Atlas)]
  API -->|Private media upload and delivery| Media[Cloudinary]
```

For the deployment split and authorization details, see [ARCHITECTURE.md](ARCHITECTURE.md).

### Repository layout

```text
client/
  src/components/    Reusable interface components
  src/pages/         Authentication and workspace screens
  src/services/      HTTP API client
  src/store/         Client and real-time state
server/
  src/models/        MongoDB models
  src/routes/        REST endpoints
  src/controllers/   Request handling
  src/middleware/    Authentication, validation, and error handling
  src/sockets/       Authenticated real-time events and call signaling
  src/services/      Media storage and shared server logic
  test/              Server tests
```

### Database design

- `users`: account identity and password hash
- `workspaces`: owner and workspace member IDs
- `channels`: workspace, visibility, and private-channel member IDs
- `messages`: sender, channel, content/attachment metadata, and timestamps

Message history is stored separately from channels and queried by channel with indexed timestamp ordering.

### REST API

Authenticated endpoints include:

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Workspaces/channels:** create and list workspaces, manage members, create/list channels, and retrieve authorized channel details
- **Messages:** list channel history, create, edit, and delete messages
- **Health:** `GET /api/health`

The server verifies identity and resource membership for protected operations; the client does not grant access by itself.

### Socket.IO events

- **Channels and messages:** `channel:join`, `channel:leave`, `message:send`, `message:new`, `message:edit`, `message:updated`, `message:delete`, `message:deleted`
- **Presence and typing:** `presence:update`, `typing:start`, `typing:stop`, `typing:update`
- **Voice calls:** `call:offer`, `call:incoming`, `call:busy`, `call:answer`, `call:answered`, `call:ice`, `call:end`, `call:ended`

Socket connections authenticate with a JWT, and channel joins and message operations are authorized on the server.

## Run locally

### Prerequisites

- Node.js 20 or newer and npm
- A MongoDB Atlas cluster or local MongoDB server
- Cloudinary credentials only if you want to test Cloudinary-backed uploads

### 1. Install dependencies

Clone the public source repository, then install dependencies from its root:

```powershell
git clone https://github.com/KAILASH-C12/CollabSpace.git
Set-Location CollabSpace
npm install
npm run install:all
```

### 2. Configure the server

Copy the example environment file and edit `.env` in the repository root:

```powershell
Copy-Item .env.example .env
```

Set `MONGO_URI` and replace `JWT_SECRET` with a random value of at least 32 characters. Keep `.env` private and never commit it. You can generate a secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

For Atlas, create a database user, allow the development machine's IP in Network Access, and use the driver connection string. URL-encode special characters in the database password. Do not expose Atlas credentials or open database access broadly.

Cloudinary is optional locally. To use it, set all three `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` values in the server `.env`. The API secret must remain server-side. Partial Cloudinary configuration is rejected.

### 3. Verify the database and start the app

```powershell
npm run verify-db --prefix server
npm run dev
```

- Client: `http://localhost:5173`
- API health: `http://localhost:5000/api/health`

For local development, the client defaults to the server on port `5000`. Set `VITE_API_URL` and `VITE_SOCKET_URL` in the client build environment when the API is hosted on a different origin.

## Deployment

Socket.IO requires a persistent Node process; do not deploy the API as a Vercel serverless function.

1. Deploy the repository's `render.yaml` Blueprint to Render for the Express/Socket.IO server.
2. Configure `MONGO_URI`, `JWT_SECRET`, and the exact production `CLIENT_URL` in Render. Add the three Cloudinary variables to Render if using Cloudinary.
3. Import the repository into Vercel and set the project **Root Directory** to `client`.
4. Set `VITE_API_URL` and `VITE_SOCKET_URL` to the Render service URL in Vercel, then deploy.
5. Set Render's `CLIENT_URL` to the Vercel production origin and restart the API.

`client/vercel.json` provides SPA route fallback. Production media should use Cloudinary; ephemeral serverless/local disk storage is not a durable production upload store.

## Checks

```powershell
npm test --prefix server
npm run check --prefix server
npm run build
npm run verify-db --prefix server
npm audit --prefix server --omit=dev
```

## AI development experience

GitHub Copilot in VS Code was used as a coding assistant; **Code0 was not used**. The project owner provided the product requirements and configured the external MongoDB and Cloudinary services. Copilot assisted with focused implementation and debugging tasks, including:

1. Turning the product requirements into an architecture, data model, API/event plan, and security/deployment checklist.
2. Tracing account registration and authentication behavior across the client, API, validation, and database layers.
3. Implementing and debugging authenticated media upload/delivery, including Cloudinary permission errors.
4. Troubleshooting voice-note recording and send behavior and improving the attachment-picker interaction and styling.
5. Adding focused server tests and verifying builds, health checks, and deployment/setup documentation.

AI suggestions were reviewed against the existing code and exercised with targeted tests and manual application checks.
