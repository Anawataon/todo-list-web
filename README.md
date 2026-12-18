# Todo List Web

A single-user to-do list web application with a Thai-language interface. Create tasks, edit their names and optional due dates, change their completion status, sort and filter the list, and manage deleted tasks.

## Technology stack

- **Frontend:** React.js, Vite, Bootstrap 5.2
- **Backend:** NestJS, TypeScript
- **Database:** PostgreSQL 17
- **Database migrations:** Flyway
- **Deployment:** Docker Compose

The application uses a monolithic architecture. NestJS serves the built React frontend and the REST API from the same origin in the Docker deployment. During development, Vite runs separately and proxies API requests to NestJS.

## Project structure

```text
01.Product Backlogs/       Acceptance criteria and BDD specifications
02.Design/                 Design document
03.Code/
  frontend/              React source and frontend package
  backend/               NestJS source and backend package
    migrations/          Versioned Flyway SQL migrations
04.Tests/                 Unit, migration and Playwright tests
05.Deployment/            Dockerfile and Docker Compose configuration
```

## Prerequisites

- Git
- Node.js 22.12 or newer and npm for local development
- Docker with the Docker Compose plugin

## 1. Install the frontend and backend

Clone the repository and install both packages using npm workspaces.

```sh
git clone https://github.com/Anawataon/todo-list-web.git
cd todo-list-web/03.Code
npm ci
```

## 2. Run the application for development

### Start PostgreSQL

Run the following commands from the repository root. The development Compose project uses its own database volume and exposes PostgreSQL at `127.0.0.1:5433`.

```sh
docker compose -p todolist-dev -f 05.Deployment/compose.yaml -f 05.Deployment/compose.dev.yaml up -d --wait db
```

### Migrate the development database

From the repository root, apply the SQL migrations before starting NestJS.

```sh
docker compose -p todolist-dev -f 05.Deployment/compose.yaml -f 05.Deployment/compose.dev.yaml run --rm flyway migrate
```

### Run the backend

In terminal 1, from the repository root, build and start NestJS.

```sh
cd 03.Code
npm run build:api
APP_PORT=3001 DATABASE_URL=postgresql://todolist:todolist-local@127.0.0.1:5433/todolist npm run start --workspace @todolist/backend
```

The API is available at <http://127.0.0.1:3001/api/tasks>. Rebuild and restart the backend after changing its source code.

### Run the frontend

In terminal 2, from the repository root, start Vite.

```sh
cd 03.Code
npm run dev --workspace @todolist/frontend
```

Open <http://127.0.0.1:5173>. Vite proxies `/api` requests to the backend on port 3001 and reloads the UI as you edit the frontend source.

To stop the development database, stop the two application processes and run this command from the repository root.

```sh
docker compose -p todolist-dev -f 05.Deployment/compose.yaml -f 05.Deployment/compose.dev.yaml down
```

## 3. Database migrations with Flyway

Migration files are stored in [`03.Code/backend/migrations`](03.Code/backend/migrations).

| Version | Description |
| --- | --- |
| V1 | Create the tasks table |
| V2 | Add the deletion timestamp |
| V3 | Add the optional due date |

Flyway records applied versions in `flyway_schema_history`. Add changes as new versioned SQL files, such as `V4__description.sql`. The initial migrations also support upgrading a pre-Flyway installation with existing tasks.

For the standard Docker deployment, run the following commands from the repository root.

```sh
# Apply pending migrations
docker compose -f 05.Deployment/compose.yaml run --rm flyway migrate

# Inspect migration history
docker compose -f 05.Deployment/compose.yaml run --rm flyway info
```

Docker Compose also applies migrations automatically when starting the application stack.

## 4. Build the Docker image and run Docker Compose

From the repository root, build the application image containing the compiled NestJS backend and React frontend.

```sh
docker compose -f 05.Deployment/compose.yaml build app
```

Start PostgreSQL, Flyway and the application, waiting for the services to be ready.

```sh
docker compose -f 05.Deployment/compose.yaml up -d --wait
```

Open <http://127.0.0.1:3000>. Both the UI and API are available on this port.

PostgreSQL data is persisted in a named Docker volume. To check the deployment or stop it while retaining data, use the following commands.

```sh
docker compose -f 05.Deployment/compose.yaml ps -a
docker compose -f 05.Deployment/compose.yaml logs app flyway
docker compose -f 05.Deployment/compose.yaml down
```

## 5. Run tests

Run unit tests and verify business logic coverage from the repository root.

```sh
npm --prefix 03.Code test
```

Run Flyway integration tests against temporary PostgreSQL databases.

```sh
npm --prefix 04.Tests run test:migration
```

Run Playwright UI tests on an isolated Compose project.

```sh
npm --prefix 04.Tests ci
cd 04.Tests
npx playwright install chromium
cd ..
TODOLIST_PORT=3307 docker compose -p todolist-test-ui -f 05.Deployment/compose.yaml up --build -d --wait
TODOLIST_TEST_PROJECT=todolist-test-ui TODOLIST_PORT=3307 npm --prefix 04.Tests test
docker compose -p todolist-test-ui -f 05.Deployment/compose.yaml down --volumes
```
