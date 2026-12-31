# Phase 2 — Database Design & ER Diagram (TaskFlow)

## Purpose
Define the SQL Server data model for TaskFlow using EF Core Code First. This document is the schema baseline for Phase 4 migrations. No application code is generated in this phase.

## Conventions
- PKs: `Guid` (`uniqueidentifier`) named `Id` unless noted (Identity tables use Identity defaults).
- Timestamps: `CreatedAt` (UTC, required), `UpdatedAt` (UTC, nullable/required per entity).
- Strings: required max lengths set explicitly; text bodies use `nvarchar(max)` only where justified (`Comment.Body`, descriptions).
- Soft-delete not used in MVP; `IsActive` used for users. Deletions are explicit and constrained.
- Audit rows (`TaskActivity`) are append-only.
- Concurrency: `RowVersion` (`rowversion`) on `TaskItem`.

## ER Diagram (logical)

```mermaid
erDiagram
    AspNetUsers ||--o{ RefreshTokens : has
    AspNetUsers ||--o{ Notifications : receives
    AspNetUsers ||--o{ TeamMembers : joins
    AspNetUsers ||--o{ ProjectMembers : joins
    AspNetUsers ||--o{ Projects : owns
    AspNetUsers ||--o{ TaskItems : creates
    AspNetUsers ||--o{ TaskItems : assigned
    AspNetUsers ||--o{ TaskComments : writes
    AspNetUsers ||--o{ TaskActivities : performs

    Teams ||--o{ TeamMembers : contains
    Teams ||--o{ Projects : groups

    Projects ||--o{ ProjectMembers : has
    Projects ||--o{ TaskItems : contains
    Projects ||--o{ TaskActivities : scopes

    TaskItems ||--o{ TaskComments : has
    TaskItems ||--o{ TaskActivities : has
    TaskItems ||--o{ Notifications : references

    AspNetUsers {
        guid Id PK
        string Email UK
        string UserName UK
        string DisplayName
        bool IsActive
        datetime CreatedAt
    }
    RefreshTokens {
        guid Id PK
        guid UserId FK
        string TokenHash UK
        datetime ExpiresAt
        datetime CreatedAt
        datetime RevokedAt
        string ReplacedByTokenHash
    }
    Teams {
        guid Id PK
        string Name UK
        string Description
        guid CreatedById FK
        datetime CreatedAt
    }
    TeamMembers {
        guid TeamId PK_FK
        guid UserId PK_FK
        datetime JoinedAt
    }
    Projects {
        guid Id PK
        string Name
        string Description
        guid TeamId FK
        guid OwnerId FK
        date StartDate
        date EndDate
        datetime CreatedAt
        datetime UpdatedAt
    }
    ProjectMembers {
        guid ProjectId PK_FK
        guid UserId PK_FK
        datetime JoinedAt
    }
    TaskItems {
        guid Id PK
        guid ProjectId FK
        string Title
        string Description
        int Status
        int Priority
        guid AssigneeId FK
        guid CreatedById FK
        datetime DueDate
        int OrderIndex
        rowversion RowVersion
        datetime CreatedAt
        datetime UpdatedAt
    }
    TaskComments {
        guid Id PK
        guid TaskId FK
        guid AuthorId FK
        string Body
        datetime CreatedAt
    }
    TaskActivities {
        guid Id PK
        guid TaskId FK
        guid ProjectId FK
        guid ActorId FK
        int Type
        string OldValue
        string NewValue
        datetime CreatedAt
    }
    Notifications {
        guid Id PK
        guid UserId FK
        int Type
        string Title
        string Message
        guid RelatedProjectId FK
        guid RelatedTaskId FK
        bool IsRead
        datetime CreatedAt
    }
```

## Entities (schema detail)

### ApplicationUser (extends IdentityUser<Guid>)
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK (Identity) |
| Email | nvarchar(256) | N | unique (Identity normalized) |
| NormalizedEmail | nvarchar(256) | N | unique index |
| UserName | nvarchar(256) | N | unique (Identity normalized) |
| DisplayName | nvarchar(100) | N | shown in UI |
| IsActive | bit | N | default 1; inactive users cannot authenticate |
| CreatedAt | datetime2 | N | UTC |
| UpdatedAt | datetime2 | Y | UTC |

Relationships: 1..* TeamMembers, ProjectMembers, RefreshTokens, Notifications, TaskComments, TaskActivities; 1..* Projects (as Owner); 1..* TaskItems (as CreatedBy); 0..* TaskItems (as Assignee).

### Role (extends IdentityRole<Guid>)
Standard ASP.NET Core Identity roles. Seeded roles: `Admin`, `ProjectManager`, `TeamMember`.

### Team
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| Name | nvarchar(100) | N | unique |
| Description | nvarchar(500) | Y | |
| CreatedById | uniqueidentifier | N | FK -> AspNetUsers.Id |
| CreatedAt | datetime2 | N | |
| UpdatedAt | datetime2 | Y | |

Indexes: unique `IX_Teams_Name`.

### TeamMember (join)
| Column | Type | Null | Notes |
|---|---|---:|---|
| TeamId | uniqueidentifier | N | PK, FK -> Teams.Id |
| UserId | uniqueidentifier | N | PK, FK -> AspNetUsers.Id |
| JoinedAt | datetime2 | N | |

Constraints: PK/unique composite (`TeamId`,`UserId`). Index `IX_TeamMembers_UserId`.

### Project
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| Name | nvarchar(150) | N | |
| Description | nvarchar(2000) | Y | |
| TeamId | uniqueidentifier | Y | FK -> Teams.Id (optional grouping) |
| OwnerId | uniqueidentifier | N | FK -> AspNetUsers.Id (PM/owner) |
| StartDate | date | Y | |
| EndDate | date | Y | must be >= StartDate when both set (app + check constraint) |
| CreatedAt | datetime2 | N | |
| UpdatedAt | datetime2 | Y | |

Indexes: `IX_Projects_OwnerId`, `IX_Projects_TeamId`. Check: `CK_Projects_EndDate`.

### ProjectMember (join, authorization boundary)
| Column | Type | Null | Notes |
|---|---|---:|---|
| ProjectId | uniqueidentifier | N | PK, FK -> Projects.Id |
| UserId | uniqueidentifier | N | PK, FK -> AspNetUsers.Id |
| JoinedAt | datetime2 | N | |

Constraints: composite PK (`ProjectId`,`UserId`). Index `IX_ProjectMembers_UserId`. A user must be a ProjectMember (or Admin) to access a project/tasks.

### TaskItem (named `TaskItem` in code to avoid `System.Threading.Tasks.Task` conflict)
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| ProjectId | uniqueidentifier | N | FK -> Projects.Id |
| Title | nvarchar(200) | N | |
| Description | nvarchar(4000) | Y | |
| Status | int | N | enum: 0=Todo,1=InProgress,2=InReview,3=Done |
| Priority | int | N | enum: 0=Low,1=Medium,2=High,3=Critical |
| AssigneeId | uniqueidentifier | Y | FK -> AspNetUsers.Id |
| CreatedById | uniqueidentifier | N | FK -> AspNetUsers.Id |
| DueDate | datetime2 | Y | |
| OrderIndex | int | N | board ordering within (ProjectId,Status) |
| RowVersion | rowversion | N | concurrency token |
| CreatedAt | datetime2 | N | |
| UpdatedAt | datetime2 | N | |

Indexes: `IX_TaskItems_ProjectId_Status_OrderIndex` (board queries/reorder), `IX_TaskItems_AssigneeId`, `IX_TaskItems_ProjectId_DueDate`.

### TaskComment
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| TaskId | uniqueidentifier | N | FK -> TaskItems.Id |
| AuthorId | uniqueidentifier | N | FK -> AspNetUsers.Id |
| Body | nvarchar(2000) | N | |
| CreatedAt | datetime2 | N | |

Index: `IX_TaskComments_TaskId_CreatedAt`.

### TaskActivity (immutable audit)
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| TaskId | uniqueidentifier | N | FK -> TaskItems.Id |
| ProjectId | uniqueidentifier | N | FK -> Projects.Id (denormalized for project feed query) |
| ActorId | uniqueidentifier | N | FK -> AspNetUsers.Id |
| Type | int | N | enum: Created,Updated,StatusChanged,Assigned,CommentAdded,Deleted,... |
| OldValue | nvarchar(500) | Y | compact summary |
| NewValue | nvarchar(500) | Y | compact summary |
| CreatedAt | datetime2 | N | |

Indexes: `IX_TaskActivities_TaskId_CreatedAt`, `IX_TaskActivities_ProjectId_CreatedAt`. No updates/deletes in normal flow.

### RefreshToken
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| UserId | uniqueidentifier | N | FK -> AspNetUsers.Id |
| TokenHash | nvarchar(256) | N | SHA-256 hash of token; unique |
| ExpiresAt | datetime2 | N | |
| CreatedAt | datetime2 | N | |
| RevokedAt | datetime2 | Y | set on rotation/logout |
| ReplacedByTokenHash | nvarchar(256) | Y | rotation chain |
| CreatedByIp | nvarchar(64) | Y | optional audit |
| RevokedByIp | nvarchar(64) | Y | optional audit |

Indexes: unique `IX_RefreshTokens_TokenHash`, `IX_RefreshTokens_UserId`.

### Notification
| Column | Type | Null | Notes |
|---|---|---:|---|
| Id | uniqueidentifier | N | PK |
| UserId | uniqueidentifier | N | FK -> AspNetUsers.Id (recipient) |
| Type | int | N | enum |
| Title | nvarchar(150) | N | |
| Message | nvarchar(1000) | N | |
| RelatedProjectId | uniqueidentifier | Y | FK -> Projects.Id (set null on project delete) |
| RelatedTaskId | uniqueidentifier | Y | FK -> TaskItems.Id (set null on task delete) |
| IsRead | bit | N | default 0 |
| CreatedAt | datetime2 | N | |

Index: `IX_Notifications_UserId_IsRead_CreatedAt`.

## Relationships & delete behavior (explicit)

| Relationship | Cardinality | Delete |
|---|---|---|
| User -> RefreshTokens | 1..* | Cascade |
| User -> Notifications | 1..* | Cascade |
| User -> TeamMembers/ProjectMembers | 1..* | Cascade |
| User -> Owned Projects / Created Tasks | 1..* | Restrict (reassign/disable instead) |
| User -> Task Assignee | 0..* | Set Null on assignee |
| User -> Comments/Activities | 1..* | Restrict (audit integrity) |
| Team -> TeamMembers | 1..* | Cascade |
| Team -> Projects | 1..* | Set Null (project outlives team grouping) |
| Project -> ProjectMembers | 1..* | Cascade |
| Project -> TaskItems | 1..* | Cascade |
| Project -> TaskActivities | 1..* | Cascade |
| TaskItem -> Comments | 1..* | Cascade |
| TaskItem -> Activities | 1..* | Cascade |
| TaskItem -> Notifications.RelatedTaskId | 0..* | Set Null |

All FK constraints enforced in DB. `Restrict` prevents accidental loss of audit/ownership.

## Authorization-relevant query rules (enforced in services)
- Admin: no project filter.
- Non-admin: project-visible only when `ProjectMembers` contains current user (or owner, per policy) AND user is active.
- Team membership grants convenience/management scope; project membership grants data access. (Project membership is the data-access boundary.)

## Ordering / drag-drop integrity
- `OrderIndex` is an integer scoped to `(ProjectId, Status)`.
- On move: transaction updates moved task status + order; reindexes affected column range (or uses gap strategy with periodic compaction). Initial implementation: contiguous reorder inside a transaction.
- `RowVersion` guards concurrent edits.

## Migration plan (Phase 4)
- `InitialCreate`: Identity tables + all domain tables/enums-as-ints + indexes + constraints.
- Seed: roles (Admin/ProjectManager/TeamMember); optional dev admin user via config (no secrets committed).
- Later migrations only for additive/necessary schema changes.

## Notes / decisions
- `Task` entity named `TaskItem` in code/DB table to avoid BCL name conflict.
- Project progress is computed (`Done / Total` tasks) at query time; no denormalized progress column in MVP.
- Notifications are persisted (for feed) and also pushed via SignalR.
- Online/offline presence is optional and not modeled in DB in MVP.
