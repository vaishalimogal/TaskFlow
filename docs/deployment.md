# Deployment Guide

This document covers local development setup and production-style deployment guidance for TaskFlow based on the repository's current implementation.

## Scope and Assumptions

- This repository contains application source code, Docker Compose for local SQL Server, EF Core migrations, and frontend build scripts.
- This repository does **not** include cloud infrastructure-as-code, CI/CD pipeline definitions, or hosted-environment manifests.
- Production-style guidance below focuses on configuring and running the existing API and Angular build artifacts safely.

## Components

- **API:** ASP.NET Core Web API (`src/TaskFlow.API`, `net10.0`)
- **Database:** SQL Server (EF Core Code First migrations in `src/TaskFlow.Infrastructure`)
- **Frontend:** Angular client (`client/`)

## Local Development

### Prerequisites

- .NET SDK 10.0
- Node.js/npm (repository includes Angular app; package metadata declares `npm@11.21.3`)
- Docker Desktop

### 1. Start SQL Server (Docker)

From repository root:

```powershell
docker compose up -d
```

`docker-compose.yml` starts:

- Image: `mcr.microsoft.com/mssql/server:2022-latest`
- Container: `taskflow-sqlserver`
- Port: `1433:1433`
- Persistent volume: `taskflow_sqlserver_data`

Check container status:

```powershell
docker compose ps
```

### 2. Configure API settings

The API requires:

- `ConnectionStrings:DefaultConnection`
- `Jwt:Key`
- `Jwt:Issuer`
- `Jwt:Audience`
- `Jwt:AccessTokenMinutes`
- `Jwt:RefreshTokenDays`

Local development defaults are already present in:

- `src/TaskFlow.API/appsettings.Development.json`
- `docker-compose.yml` (SQL Server container settings)

These values are for local development only. Do not reuse development credentials/signing keys outside local development.

Preferred configuration methods:

- **Local development:** .NET user-secrets or environment variables.
- **Deployed environments:** environment variables / secret store provided by the hosting platform.

Example using .NET user-secrets (run in `src/TaskFlow.API`):

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<sql-server-connection-string>"
dotnet user-secrets set "Jwt:Key" "<strong-random-signing-key>"
dotnet user-secrets set "Jwt:Issuer" "TaskFlow.API"
dotnet user-secrets set "Jwt:Audience" "TaskFlow.Client"
dotnet user-secrets set "Jwt:AccessTokenMinutes" "15"
dotnet user-secrets set "Jwt:RefreshTokenDays" "7"
```

Environment variable equivalents use `__` as the separator, for example:

- `ConnectionStrings__DefaultConnection`
- `Jwt__Key`
- `Jwt__Issuer`
- `Jwt__Audience`
- `Jwt__AccessTokenMinutes`
- `Jwt__RefreshTokenDays`

### 3. Apply EF Core migrations

From repository root:

```powershell
dotnet ef database update --project src/TaskFlow.Infrastructure --startup-project src/TaskFlow.API
```

Notes:
- The repository contains the `InitialCreate` migration.
- On startup, the API seeds missing Identity roles (`Admin`, `ProjectManager`, `TeamMember`).
- In the `Testing` environment, the app calls `EnsureCreatedAsync()`; normal development/deployment should use EF Core migrations.

### 4. Run the API locally

```powershell
dotnet run --project src/TaskFlow.API
```

Launch profile URLs (`src/TaskFlow.API/Properties/launchSettings.json`):

- `http://localhost:5282`
- `https://localhost:7165` (HTTPS profile)

Swagger UI is enabled in Development at `/swagger`.

### 5. Run the frontend locally

```powershell
cd client
npm install
npm start
```

The development build uses `src/environments/environment.development.ts` with:

- `apiBaseUrl: http://localhost:5282/api`

The production environment file (`src/environments/environment.ts`) sets:

- `apiBaseUrl: /api`

This means a production deployment should serve the frontend and API under compatible routing (same origin `/api`) or adjust the frontend environment/build configuration accordingly.

## Production-Style Deployment Guidance

### API build/publish

Build:

```powershell
dotnet build TaskFlow.sln -c Release
```

Run tests before publishing:

```powershell
dotnet test TaskFlow.sln -c Release
```

Publish API:

```powershell
dotnet publish src/TaskFlow.API/TaskFlow.API.csproj -c Release -o ./artifacts/api
```

### Frontend build

```powershell
cd client
npm ci
npm run build
```

The production build output is generated under `client/dist/` (Angular build output).

### Runtime configuration (required)

Provide these settings in the target environment:

- SQL Server connection string (`ConnectionStrings:DefaultConnection`)
- JWT signing key and token settings (`Jwt:*`)
- ASP.NET Core environment (`ASPNETCORE_ENVIRONMENT=Production` for production)

Security notes:

- Use a strong, unique JWT signing key per environment.
- Do not commit secrets or production connection strings.
- The sample development key/connection string in repository config files are development-only.

### Database deployment

- Use a SQL Server instance reachable by the API.
- Apply migrations during deployment (controlled rollout) or as a pre-start deployment step:

```powershell
dotnet ef database update --project src/TaskFlow.Infrastructure --startup-project src/TaskFlow.API
```

- Ensure the deployment identity has permissions required for schema migration.
- Back up the database before applying migrations in a persistent environment.

### Hosting / networking considerations

- Expose the API over HTTPS in production.
- Ensure the frontend can reach the API at the configured `apiBaseUrl`.
- If frontend and API are hosted on different origins, configure CORS in the API (not currently configured in `Program.cs`) and review SignalR/auth settings.
- SignalR requires authenticated access to `/hubs/taskflow`; reverse proxies must support WebSocket/forwarded headers as needed by the hosting setup.

### Post-deployment checks

- `GET /health` returns status OK.
- Swagger (if enabled for the environment) loads and API endpoints respond.
- Auth flow works (`register`/`login`/`refresh`/`me`).
- A SignalR client can connect to `/hubs/taskflow` and join a project it can access.
- Database migrations are applied and role seeding has completed (roles exist).

## Operational Limitations (Current Repository)

- No Dockerfile/container image definition for the API or frontend is included.
- No reverse-proxy configuration (Nginx/IIS/Apache) is included.
- No CI/CD workflow files are included.
- No automated secret management integration is included beyond standard .NET configuration/environment variable support.
