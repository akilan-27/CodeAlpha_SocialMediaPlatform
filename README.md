# Orbit

**CodeAlpha Full Stack Development Internship · Task 2 · Social Media Platform**

Orbit is a small developer community. Share a project update, add a screenshot, follow the author of an interesting post and join the discussion. Explore is public. Following and Saved are personalized to the signed-in account.

## Features

- Register, sign in by email or username and sign out.
- Write posts of up to 500 characters with a live counter, topic and optional image preview.
- Search posts, switch between Explore and Following, or save a post to a private reading list.
- Like and unlike posts. Expand a conversation, add a reply and remove your own replies without reloading.
- Search for people and follow or unfollow them. Open a profile to see posts and clickable follower and following lists.
- Change your display name, bio and avatar colour. Delete your own posts and their attachments.

## Run locally

Use Node.js 24.2 or later in the Node 24 series, npm and Git. The app installs SQLite and image-processing libraries through npm. If no native binary matches your system, a C++ toolchain and Python may be required.

```sh
git clone https://github.com/akilan-27/CodeAlpha_SocialMediaPlatform.git
cd CodeAlpha_SocialMediaPlatform
npm install
```

Copy `.env.example` to `.env`. Use `Copy-Item .env.example .env` in Windows PowerShell or `cp .env.example .env` on macOS or Linux. The development defaults work without changes.

```sh
npm run seed
npm test
npm start
```

Open [Orbit](http://127.0.0.1:3102). Press Ctrl+C to stop the server. The first seed creates five fictional profiles, 12 posts, 16 comments, 24 likes and nine follows. A database marker prevents subsequent seed runs from duplicating records or undoing changes. Tests use an isolated database.

### Demo accounts

| Name | Username | Email | Password |
| --- | --- | --- | --- |
| Maya Iyer | maya | `maya@example.com` | `OrbitDemo!27` |
| Arun Roy | arun | `arun@example.com` | `OrbitDemo!27` |
| Zoe Chen | zoe | `zoe@example.com` | `OrbitDemo!27` |
| Dev Patel | dev | `dev@example.com` | `OrbitDemo!27` |
| Nila Joseph | nila | `nila@example.com` | `OrbitDemo!27` |

**Try it with two windows.** Sign in as Nila and publish a short update. Open a private window as Dev, search for Nila and follow her. Open Following, like the update and add a comment. Refresh Nila’s page to read the reply. Dev can remove his comment, while only Nila can delete her post.

Use fictional details and images you have permission to share. Profiles, post attachments, comments and follow lists are public to visitors. Demo credentials are public too.

## Architecture

The four pages use responsive CSS, vanilla JavaScript and the Fetch API. Express 5 serves HTML and JSON on the same origin. SQLite stores profiles, sessions, posts, likes, comments, follows and bookmarks. Foreign keys remove linked records when posts are deleted. Each follow, bookmark or like has a unique pair of IDs. DM Sans and Lucide icons are served locally.

A seven-day JWT travels in an HttpOnly, SameSite cookie. A session record allows logout to revoke the token. Passwords use bcrypt with cost 12. Express checks the signed-in user's identity before mutations, and author IDs restrict deletion. Helmet, origin checks, account rate limits, bound SQL values and escaped text protect the application.

### Images

Multer accepts up to one image per post, with a 3 MiB input limit. Sharp checks the decoded format, rejects animated images and inputs over 20 megapixels, respects orientation, and writes a WebP with a maximum side of 1,600 pixels. The original filename and metadata are discarded. The generated filename is stored with the post. Deleting a post removes its local image.

### Folder structure

| Path | Responsibility |
| --- | --- |
| [server/app.js](server/app.js) and [server/server.js](server/server.js) | Express configuration, HTTP startup and shutdown |
| [server/db/](server/db/) | SQLite connection, schema and repeatable seed |
| [server/middleware/](server/middleware/) | Authentication, uploads, validation and error handling |
| [server/routes/](server/routes/) | Accounts, profiles, posts and comments |
| [public/](public/) | Feed, profile, login and registration pages |
| [public/js/](public/js/) and [public/css/](public/css/) | API client, interactions and responsive styling |
| [public/uploads/](public/uploads/) | Runtime images excluded from source control |
| [tests/smoke.test.js](tests/smoke.test.js) | HTTP, database and image tests |

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Local network binding |
| `PORT` | `3102` | HTTP port |
| `DB_FILE` | `orbit.sqlite` | Database path relative to the project directory or an absolute path |
| `NODE_ENV` | `development` | Production enables secure cookies and skips the demo data |
| `JWT_SECRET` | Empty | Development uses a fresh random key at startup, which signs users out on restart |

For hosting, use a fresh database without demo logins, HTTPS, a reverse proxy preserving the original Host header and persistent storage for the database and uploads. Production requires a private random signing secret of at least 32 bytes. Generate one locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Store it outside Git. This project uses a single server, local files and an in-process rate limiter. Public deployment would also need moderation and a backup plan.

## REST API

Send JSON unless uploading a file. Requests use same-origin cookies. Private routes require login. Public responses can reflect the signed-in viewer's follow, like and save states. Error responses include an `error` string.

| Method | Route | Access | Behaviour |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Accepts `username`, `displayName`, `email` and `password`. Creates a user and session. |
| POST | `/api/auth/login` | Public | Accepts `identifier` (email or username) and `password`. |
| POST | `/api/auth/logout` | Private | Revokes the session and clears the cookie. |
| GET | `/api/auth/me` | Private | Returns the current user. |
| GET | `/api/users` | Public | Search by `q`, with counts and `isFollowing`. |
| GET | `/api/users/:username` | Public | Profile, counts and posts with `offset` and `limit`. |
| PATCH | `/api/users/me` | Private | Updates `displayName`, `bio` or six-digit hex `avatarColor`. |
| POST | `/api/users/:id/follow` | Private | Toggles a follow. Returns `following` and `followerCount`. Self-follow returns 400. |
| GET | `/api/users/:id/followers` | Public | People following the user. |
| GET | `/api/users/:id/following` | Public | People the user follows. |
| GET | `/api/posts` | Mixed | Explore is public. Following and Saved require login. |
| POST | `/api/posts` | Private | Required `content`, optional `topic` and optional multipart `image` (JPEG, PNG or WebP). |
| DELETE | `/api/posts/:id` | Author | Removes a post, its image and associated activity. |
| POST | `/api/posts/:id/like` | Private | Toggles a like and returns `liked` and `likeCount`. |
| POST | `/api/posts/:id/save` | Private | Toggles a private bookmark and returns `saved`. |
| GET | `/api/posts/:id/comments` | Public | Lists comments in chronological order with authors. |
| POST | `/api/posts/:id/comments` | Private | Adds `content` of 1–500 characters. |
| DELETE | `/api/comments/:id` | Author | Deletes the caller's own reply. |

The feed accepts `tab=explore`, `tab=following` or `tab=saved`. Use `q` for text search, `limit` for page size (default 10, maximum 50) and `offset` for pagination. The response includes `posts` and `hasMore`. Each post includes the author, `likeCount`, `commentCount`, `likedByMe` and `savedByMe`.

## Verification

`npm test` starts an HTTP server on an available local port and runs eleven tests. These cover repeatable seeding, page and asset loading, login, session revocation, profile edits, feed pagination, follow lists, ownership rules, bookmark privacy, photo processing and invalid uploads. The test database is removed on completion.

## Two-minute LinkedIn video walkthrough script

| Time | On screen | Suggested narration |
| --- | --- | --- |
| 0:00–0:15 | Explore feed | “This is Orbit, my second full-stack project for CodeAlpha. It’s a community where developers can share updates, ask questions and follow projects they care about.” |
| 0:15–0:35 | Sign in, open a profile and edit the bio | “I can sign in with a username or an email. Every member has a profile that shows their bio, posts and follow lists. I’ll edit the bio and change the colour behind my initials.” |
| 0:35–0:55 | Publish an update | “I’ll post a short project update and attach an image. The preview shows the selected file. The server checks its size and format and saves a smaller WebP version.” |
| 0:55–1:15 | Search for a person, follow them and switch tabs | “Explore shows the whole community. Following shows posts from developers I follow. The search box helps me find a person, and their profile shows who else follows them.” |
| 1:15–1:35 | Like, comment, bookmark and remove a reply | “I can like an update, leave a comment and save it privately. Replies open directly under a post. I can delete my own replies, and the server checks authorship before removing anything.” |
| 1:35–2:00 | Open the schema, tests and repository | “The frontend uses HTML, CSS and JavaScript. Express handles the API and SQLite stores relationships between users and posts. The tests cover login, privacy, image uploads and more. The source code and demo accounts are in my CodeAlpha_SocialMediaPlatform repository.” |

Tag **@CodeAlpha** and include the [public GitHub link](https://github.com/akilan-27/CodeAlpha_SocialMediaPlatform) in the post. Keep passwords and private files out of the recording.
