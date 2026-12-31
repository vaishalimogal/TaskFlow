# TaskFlow Architecture

## Overview

TaskFlow is a layered ASP.NET Core Web API with an Angular client. The API exposes REST endpoints under `/api/v1`, uses JWT Bearer authentication, persists data in SQL Server through EF Core, and pushes real-time updates through a SignalR hub.

## Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["Angular Client (client/)"]
        UI[Feature Pages\nAuth / Dashboard / Projects / Kanban / Tasks / Team / Notifications]
        State[Core Services + Signals/RxJS\nAuthService, API services, SignalRService]
        Guard[Route Guards + HTTP Interceptor]
        UI --> State
        Guard --> State
    end

    subgraph API["TaskFlow.API"]
        C[Controllers\nAuth/Teams/Projects/Tasks/Comments/Activity/Notifications/Dashboard]
        MW[GlobalExceptionMiddleware]
        HUB[SignalR Hub\n/hubs/taskflow]
        RT[TaskFlowRealtimeNotifier]
        C --> MW
    end

    subgraph App["TaskFlow.Application"]
        DTO[DTOs + Validators]
        IF[Interfaces\nServices / Auth / Realtime / CurrentUser]
        POL[Policies & Roles\nAppPolicies / AppRoles]
    end

    subgraph Infra["TaskFlow.Infrastructure"]
        SVC[Business Services\nAuth/Team/Project/Task/Comment/Activity/Notification/Dashboard]
        SEC[Security\nProjectAuthorizationService]
        AUTH[Auth\nJwtTokenService / RefreshTokenService / IdentityDataSeeder]
        DBCTX[TaskFlowDbContext + EF Configurations + Migrations]
    end

    subgraph Data["Data"]
        SQL[(SQL Server\nTaskFlowDb)]
    end

    State -->|HTTP JSON /api/v1 + Bearer JWT| C
    State <-->|WebSocket/SignalR + access_token| HUB
    C --> IF
    C --> DTO
    C --> POL
    MW --> C
    IF --> SVC
    SVC --> SEC
    SVC --> AUTH
    SVC --> DBCTX
    AUTH --> DBCTX
    DBCTX --> SQL
    RT --> HUB
    SVC --> IF
    API --> App
    API --> Infra
    Infra --> App
```

## Module Responsibilities

| Module | Responsibility |
|---|---|
| `src/TaskFlow.Domain` | Domain entities (`ApplicationUser`, `Team`, `Project`, `TaskItem`, `TaskComment`, `TaskActivity`, `Notification`, `RefreshToken`, join entities) and enums. |
| `src/TaskFlow.Application` | API contracts (DTOs), service interfaces, validators, application exceptions, and security constants (`AppRoles`, `AppPolicies`). |
| `src/TaskFlow.Infrastructure` | EF Core persistence (`TaskFlowDbContext`, entity configurations, migrations), Identity integration, JWT/refresh-token services, business services, and project authorization checks. |
| `src/TaskFlow.API` | HTTP endpoints (controllers), global exception middleware, SignalR hub, DI composition in `Program.cs`, current-user accessor, and real-time notifier adapter. |
| `client/` | Angular UI, routing, guards, auth interceptor, API clients, and SignalR client service. |
| `tests/` | Unit and integration tests for backend behavior. |

## Request Flow (HTTP)

```mermaid
sequenceDiagram
    participant U as Angular Client
    participant I as Auth Interceptor
    participant API as API Controller
    participant M as GlobalExceptionMiddleware
    participant S as Application/Infrastructure Service
    participant A as Authorization Check
    participant DB as EF Core / SQL Server

    U->>I: API request
    I->>I: Attach Bearer token (if available)\nAttach X-SignalR-ConnectionId (if connected)
    I->>API: HTTP /api/v1/...
    API->>M: Execute pipeline
    M->>S: Call service
    S->>A: Validate access/role/project membership/task rules
    A->>DB: Query authorization data
    S->>DB: Read/write domain data
    DB-->>S: Result
    S-->>API: DTO/result or AppException
    API-->>I: JSON response (or ProblemDetails)
    I-->>U: Observable result
```

Notes:
- `GlobalExceptionMiddleware` maps application exceptions to HTTP responses with `ProblemDetails`.
- Controllers use JWT-authenticated user identity (`ICurrentUserService`) and pass the current user ID into services.

## Authentication Flow

```mermaid
sequenceDiagram
    participant C as Angular AuthService
    participant A as AuthController
    participant AS as AuthService (Infrastructure)
    participant IM as ASP.NET Identity / UserManager
    participant JWT as JwtTokenService
    participant RT as RefreshTokenService
    participant DB as SQL Server

    C->>A: POST /api/v1/auth/login (email, password)
    A->>AS: LoginAsync
    AS->>IM: Validate user/password/lockout/active
    AS->>JWT: Create access token (claims + roles)
    AS->>RT: Generate refresh token + hash
    AS->>DB: Store refresh token hash
    AS-->>C: Access token + refresh token + user

    C->>C: Store access token in memory\nStore refresh token in localStorage

    C->>A: POST /api/v1/auth/refresh (refresh token)
    A->>AS: RefreshAsync
    AS->>DB: Validate stored token hash (not revoked/expired)
    AS->>DB: Revoke old token and store replacement (rotation)
    AS->>JWT: Create new access token
    AS-->>C: New access + refresh tokens
```

Auth implementation details (from code):
- Access tokens are JWTs signed with HMAC SHA-256 (`JwtTokenService`) and include user/role claims.
- Refresh tokens are random values; only SHA-256 hashes are stored (`RefreshTokenService`, `RefreshToken` entity).
- Refresh rotates the stored token (old token revoked, replacement hash recorded).
- Logout revokes the presented refresh token for the current user.
- The Angular client restores a session on startup by calling refresh when a stored refresh token exists.
- The HTTP interceptor attaches bearer tokens to API requests and retries once after a 401 by attempting refresh.

## SignalR Flow

```mermaid
sequenceDiagram
    participant C as Angular SignalRService
    participant H as TaskFlowHub (/hubs/taskflow)
    participant API as Tasks/Comments API
    participant S as Task/Comment Service
    participant N as TaskFlowRealtimeNotifier
    participant G as SignalR Project Group

    C->>H: Connect (JWT access token)
    C->>H: JoinProject(projectId)
    H->>H: Authorize project access
    H-->>C: Added to group project:{projectId}

    C->>API: Mutation request (create/update/move/assign/delete/comment)
    API->>S: Execute command
    S-->>API: Result
    API->>N: Publish realtime event
    N->>G: Group event (excluding origin connection when header present)
    N->>C: User-targeted notificationReceived (when applicable)
```

Real-time details (from code):
- Hub: `TaskFlowHub` at `/hubs/taskflow`, `[Authorize]`.
- Group name format: `project:{projectId}`.
- Client-to-hub methods: `JoinProject`, `LeaveProject`.
- Server events: `taskCreated`, `taskUpdated`, `taskStatusChanged`, `taskAssigned`, `taskDeleted`, `taskCommentAdded`, `notificationReceived`.
- The frontend sends `X-SignalR-ConnectionId` on API requests when connected; the notifier uses it to avoid echoing project-group events back to the originating connection.

## Data Model Reference

The ER diagram and table-level schema baseline are documented in [phase-2-database-design.md](phase-2-database-design.md).
