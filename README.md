# TaskFlow

![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?logo=dotnet&logoColor=white)
![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

TaskFlow is a team task management application with a .NET 10 Web API backend and an Angular frontend. It supports authentication, team and project management, task tracking on a Kanban board, comments, activity history, notifications, and real-time project updates over SignalR.

## Features

- JWT authentication with refresh-token rotation (`register`, `login`, `refresh`, `logout`, `me`).
- Role-based authorization (`Admin`, `ProjectManager`, `TeamMember`) with project-level access checks.
- Team management (list/details and admin-managed create/update/delete/member management).
- Project management (list/details/create/update/delete, project members, computed task progress).
- Task management (project task list/create, task detail/update/delete, status move, order move, assignment).
- Task comments and task/project activity history.
- Notifications (list, mark one read, mark all read) and dashboard summary.
- Real-time task and notification events via SignalR.

## Tech Stack

- **Backend:** ASP.NET Core Web API (`net10.0`), C#, EF Core 10, ASP.NET Core Identity, JWT Bearer authentication, SignalR, Swashbuckle (Swagger).
- **Database:** SQL Server 2022 (Docker Compose for local development), EF Core Code First migrations.
- **Frontend:** Angular 22 (standalone components), Angular Router, Angular Material/CDK, RxJS, `@microsoft/signalr`.
- **Tests:** xUnit + FluentAssertions + Moq (`TaskFlow.UnitTests`), ASP.NET Core integration tests with `WebApplicationFactory` (`TaskFlow.IntegrationTests`), Vitest for the Angular client.

## Architecture

The backend follows a layered structure:

- `TaskFlow.Domain` - entities and enums.
- `TaskFlow.Application` - DTOs, interfaces, validators, application exceptions, authorization policy/role constants.
- `TaskFlow.Infrastructure` - EF Core `DbContext`, configurations, migrations, Identity/auth services, business services, security services.
- `TaskFlow.API` - controllers, middleware, SignalR hub, DI wiring, API startup.

The Angular client is organized by feature (`auth`, `dashboard`, `projects`, `kanban-board`, `tasks`, `team`, `notifications`) with shared core services/models/guards/interceptors.

See [docs/architecture.md](docs/architecture.md) for the architecture diagram and request/real-time flows.

## Roles and Permissions

| Area | Admin | ProjectManager | TeamMember |
|---|---|---|---|
| Teams | Full CRUD and member management | View teams they belong to (list/details access controlled by service) | View teams they belong to (list/details access controlled by service) |
| Projects | View/manage projects (project existence/access rules apply) | Create projects; manage projects they own or are a member of | View projects they own or are a member of |
| Project members | Manage when project-manage access is allowed | Manage when project-manage access is allowed | No project-member management |
| Tasks | View/manage tasks in accessible projects; can update status/comment on accessible tasks | Manage tasks in projects they can manage; can update status/comment on accessible project tasks | View project tasks when they have project access; status update/comment limited to tasks assigned to them (with project access) |
| Comments / activity | Access follows task/project access rules | Access follows task/project access rules | Access follows task/project access rules |
| Notifications / dashboard | Authenticated user sees own notifications and summary | Authenticated user sees own notifications and summary | Authenticated user sees own notifications and summary |

Notes:
- Team create/update/delete/member endpoints require the `AdminOnly` policy.
- Project creation requires `ProjectManagerOrAdmin`.
- Project and task operations also enforce service-level authorization (`ProjectAuthorizationService` / service checks). Access depends on active user status, role, project ownership/membership, and task assignment where applicable.

## Prerequisites

- [.NET SDK 10.0](https://dotnet.microsoft.com/download) (project targets `net10.0`)
- [Node.js](https://nodejs.org/) and npm (client `packageManager` is `npm@11.21.3`)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (recommended for local SQL Server)
- SQL Server 2022 (or a compatible SQL Server instance). The included Docker Compose file provides SQL Server 2022; you can also use an existing SQL Server/LocalDB instance by changing the connection string.

## Local Setup

### 1. Start SQL Server

From the repository root:

```powershell
docker compose up -d
```

This starts a SQL Server 2022 Developer container (`taskflow-sqlserver`) on port `1433` using the settings in `docker-compose.yml`. The Docker Compose file is for local development only and contains development credentials.

### 2. Configure the API

The API reads configuration from `src/TaskFlow.API/appsettings.json` and environment-specific settings. `src/TaskFlow.API/appsettings.Development.json` contains local development values and should be treated as local, untracked, secret-bearing configuration (do not commit real secrets).

For local development, prefer .NET user-secrets or environment variables. Required settings:

- `ConnectionStrings:DefaultConnection`
- `Jwt:Key`
- `Jwt:Issuer`
- `Jwt:Audience`
- `Jwt:AccessTokenMinutes`
- `Jwt:RefreshTokenDays`

Example (user-secrets, run from `src/TaskFlow.API`):

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "<your-connection-string>"
dotnet user-secrets set "Jwt:Key" "<your-signing-key>"
dotnet user-secrets set "Jwt:Issuer" "TaskFlow.API"
dotnet user-secrets set "Jwt:Audience" "TaskFlow.Client"
dotnet user-secrets set "Jwt:AccessTokenMinutes" "15"
dotnet user-secrets set "Jwt:RefreshTokenDays" "7"
```

Environment variable equivalents use `__` as the separator (for example, `ConnectionStrings__DefaultConnection`, `Jwt__Key`). A `.env` file is ignored by git in this repository, but the API does not automatically load `.env` files; use your shell/host environment or user-secrets.

If you use a non-Docker SQL Server instance (including LocalDB), update `ConnectionStrings:DefaultConnection` to match that instance.

### 3. Apply database migrations

```powershell
dotnet ef database update --project src/TaskFlow.Infrastructure --startup-project src/TaskFlow.API
```

The repository includes the `InitialCreate` EF Core migration. The API seeds missing Identity roles (`Admin`, `ProjectManager`, `TeamMember`) at startup.

### 4. Run the API

```powershell
dotnet run --project src/TaskFlow.API
```

Development launch profiles (from `src/TaskFlow.API/Properties/launchSettings.json`):

- HTTP: `http://localhost:5282` (launches Swagger)
- HTTPS: `https://localhost:7165` (also listens on `http://localhost:5282`)

### 5. Run the frontend

```powershell
cd client
npm install
npm start
```

The Angular dev server uses the development environment configuration (`src/environments/environment.development.ts`), which points API requests to `http://localhost:5282/api`.

## Test Commands

Backend (solution):

```powershell
dotnet test TaskFlow.sln
```

Frontend (from `client/`):

```powershell
npm test
```

## API and Swagger

- Swagger UI (Development): `http://localhost:5282/swagger` or `https://localhost:7165/swagger` (based on launch profile).
- OpenAPI document: `/swagger/v1/swagger.json`.
- Health check: `GET /health`.
- API base route: `/api/v1/...`

Main API areas:

- Auth: `/api/v1/auth/*`
- Teams: `/api/v1/teams/*`
- Projects: `/api/v1/projects/*`
- Tasks: `/api/v1/projects/{projectId}/tasks`, `/api/v1/tasks/*`
- Comments: `/api/v1/tasks/{taskId}/comments`
- Activity: `/api/v1/tasks/{taskId}/activity`, `/api/v1/projects/{projectId}/activity`
- Notifications: `/api/v1/notifications/*`
- Dashboard: `/api/v1/dashboard/summary`

## Real-time Notes

- SignalR hub endpoint: `/hubs/taskflow` (authenticated).
- The client connects with the JWT access token via SignalR `accessTokenFactory`.
- Clients join a project group by calling `JoinProject(projectId)`; the hub authorizes project access before adding the connection to the `project:{projectId}` group.
- Project-group events: `taskCreated`, `taskUpdated`, `taskStatusChanged`, `taskAssigned`, `taskDeleted`, `taskCommentAdded`.
- User-targeted event: `notificationReceived`.
- Task/comment/project task mutations publish real-time events after the API operation completes. The notifier excludes the originating SignalR connection when the `X-SignalR-ConnectionId` request header is present.

## Project Structure

```text
TaskFlow/
  src/
    TaskFlow.API/            # Web API, controllers, middleware, SignalR hub, DI/startup
    TaskFlow.Application/    # DTOs, interfaces, validators, policies/roles, app exceptions
    TaskFlow.Domain/         # Entities and enums
    TaskFlow.Infrastructure/  # EF Core DbContext/config/migrations, auth, services, security
  client/                    # Angular frontend
  tests/
    TaskFlow.UnitTests/      # Unit tests
    TaskFlow.IntegrationTests/ # Integration tests
  docs/
    phase-2-database-design.md
    architecture.md
    deployment.md
  docker-compose.yml
  TaskFlow.sln
```

## Screenshots

![Dashboard](docs/screenshots/dashboard.png)

![Projects](docs/screenshots/projects.png)

![Kanban Board](docs/screenshots/board.png)

## Documentation

- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [ER Diagram / Database Design](docs/phase-2-database-design.md)

## Limitations and Future Improvements

- No production cloud deployment artifacts are included (no IaC, hosted environment config, or CI/CD pipeline definitions in this repository).
- Local development configuration files contain development-only values; production secrets and environment configuration must be supplied externally.
- CORS is configured for local Angular dev origin (`http://localhost:4200`) in the API; adjust policy for other environments.
- Real-time presence (online/offline users) is not modeled.
- Some management operations are role/policy-gated by design (for example, team management is admin-only; project creation is admin/project-manager only).
- No Dockerfile/container image definition for the API or frontend is included in this repository.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md) for reporting guidance.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
