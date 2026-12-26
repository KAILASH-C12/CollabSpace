# CollabSpace Architecture

## Runtime

The application is an MERN monorepo:

- `client/` is a React/Vite single-page application.
- `server/` is an Express API and Socket.IO server.
- MongoDB stores users, workspaces, channels, and messages.
- JWTs authenticate REST requests and socket connections.

For deployment, Vercel serves the static Vite client. A long-running WebSocket-capable Node host (for example Render) runs Express and Socket.IO; MongoDB Atlas stores records. Production uploads use authenticated Cloudinary assets delivered through the API after authorization checks. Local development can use backend disk storage when Cloudinary is not configured.

## Request Flow

1. The client submits credentials or protected actions through Axios.
2. Express authenticates the JWT and resolves the current user.
3. Controllers validate input and call authorization services.
4. Mongoose reads or writes MongoDB.
5. REST responses use a consistent `success/data/error` structure.

## Real-Time Flow

1. The client connects to Socket.IO with the JWT in `auth.token`.
2. The server verifies the JWT and loads the current user.
3. The client joins an authorized channel room.
4. The server rechecks channel authorization before persistence.
5. The message is stored in MongoDB.
6. The server broadcasts `message:new` only to the channel room.
7. Typing events remain ephemeral and scoped to the channel.
8. Presence is derived from active socket counts, preventing false offline states across multiple tabs.

## Authorization

- Workspace operations require workspace membership.
- Channel creation requires workspace ownership in the MVP.
- Public channel access requires workspace membership.
- Private channel access requires membership in the channel member list.
- Message edits and deletes require the authenticated sender to own the message.

## Database Collections

- `users`: account identity and password hash
- `workspaces`: owner and workspace member IDs
- `channels`: workspace, channel type, and private member IDs
- `messages`: sender, channel, content, and timestamps

Messages use a separate collection and indexed channel/timestamp queries rather than embedding history in channels.
