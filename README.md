# Projects Hub Workspace

Projects Hub Workspace is a hub for independently run projects. Each app has its own frontend server and backend server.

## Projects and ports

| App | Frontend | Backend |
| --- | --- | --- |
| Projects Hub Workspace hub | `http://localhost:5173` | `http://localhost:8081` |
| Companion | `http://localhost:5174` | `http://localhost:8082` |
| Daily Business Affairs | `http://localhost:5175` | `http://localhost:8083` |
| The Edible Cart | `http://localhost:5176` | `http://localhost:8084` |
| SpendWise | `http://localhost:5178` | `http://localhost:8085` |

Port assignments are listed in [`ports.properties`](ports.properties).

## Run servers in IntelliJ

Open IntelliJ's built-in Terminal at the workspace root and start all services in one session. The script checks all ten assigned ports for up to 120 seconds, prints a `[READY]`, `[FAILED]`, or `[TIMEOUT]` status for each service, then summarizes readiness while streaming service logs with name prefixes. These checks confirm that a TCP listener is available on each port. Press **Ctrl+C** in that terminal to stop all services.

### Run All

```powershell
.\scripts\start-workspace.ps1
```

The service commands below are useful when starting one service by itself.

### Projects Hub Workspace hub frontend

```powershell
Set-Location hub/frontend; npm.cmd run dev
```

Open [http://localhost:5183](http://localhost:5183).

### Projects Hub Workspace hub backend

```powershell
Set-Location (Get-Location).Path; & .\gradlew.bat -p hub/backend bootRun
```

The project registry API is at `http://localhost:8081/api/projects`.

### Companion frontend

```powershell
Set-Location projects/companion/frontend; npm.cmd run dev
```

Open [http://localhost:5174](http://localhost:5174).

### Companion backend

```powershell
& .\gradlew.bat -p projects/companion/backend bootRun
```

The chat API listens on port 8082. It uses Ollama at `http://localhost:11434` with `llama3.2:3b` by default; configure `OLLAMA_BASE_URL` and `OLLAMA_MODEL` to change those values.

### Daily Business Affairs frontend

```powershell
Set-Location projects/daily-business-affairs; npm.cmd run dev:frontend
```

Open [http://localhost:5175](http://localhost:5175).

### Daily Business Affairs backend

From the workspace root, install the Daily Business Affairs backend dependencies with:

```powershell
npm --prefix projects/daily-business-affairs/backend install
```

Then use the service launcher:

```powershell
Set-Location projects/daily-business-affairs/backend; npm.cmd run dev
```

The API listens on port 8083.

### The Edible Cart

The Edible Cart is in `projects/TheEdibleCart/`. Start its backend in one IntelliJ terminal:

```powershell
Set-Location projects/TheEdibleCart/backend; mvn spring-boot:run "-Dspring-boot.run.arguments=--server.port=8084"
```

Install the frontend dependencies once, then start Vite in another terminal:

```powershell
Set-Location projects/TheEdibleCart/frontend; npm install
npm run dev -- --host 0.0.0.0 --port 5176
```

Open the project from its Hub card at `http://localhost:5176`.

### SpendWise

SpendWise is available at `http://localhost:5178`; its API listens on port 8085. Both services are included in Run All. To start them individually from the workspace root, use separate IntelliJ Terminal tabs.

Install frontend dependencies once:

```powershell
Set-Location projects/SpendWise; npm install
```

Start the frontend:

```powershell
Set-Location projects/SpendWise; npm.cmd run dev -- --host 0.0.0.0 --port 5178
```

Start the backend in another tab:

```powershell
Set-Location projects/SpendWise/backend; $env:PORT='8085'; $env:SPENDWISE_ALLOWED_ORIGIN='http://localhost:5178'; mvn spring-boot:run
```

The Vite development server proxies `/api` requests to the backend at `http://localhost:8085`.

## Project layout

- `hub/frontend/` — Projects Hub Workspace hub frontend
- `hub/backend/` — Projects Hub Workspace Spring Boot API and project registry
- `projects/companion/frontend/` — Companion web frontend, plus native Android and iOS clients
- `projects/companion/backend/` — Companion Spring Boot API
- `projects/daily-business-affairs/frontend/` — Daily Business Affairs frontend
- `projects/daily-business-affairs/backend/` — Daily Business Affairs Node.js API
- `projects/TheEdibleCart/` — The Edible Cart React storefront and Spring Boot API
- `projects/SpendWise/` — SpendWise Vite frontend and Spring Boot API
- `scripts/` — PowerShell launchers that open each service in its own terminal

Add or update hub cards in `hub/backend/src/main/resources/projects.json`.

