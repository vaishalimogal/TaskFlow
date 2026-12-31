# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) where practical.

## [0.1.0] - 2026-12-31

### Added

- Initial TaskFlow application baseline.
- ASP.NET Core Web API (`net10.0`) with layered solution structure (`Domain`, `Application`, `Infrastructure`, `API`).
- JWT authentication with refresh-token rotation (`register`, `login`, `refresh`, `logout`, `me`).
- Role-based authorization (`Admin`, `ProjectManager`, `TeamMember`) and project-level access checks.
- Team management endpoints (list/details and admin-managed create/update/delete/member management).
- Project management endpoints (list/details/create/update/delete, members, computed task progress).
- Task management endpoints (project task list/create, task detail/update/delete, status move, order move, assignment).
- Task comments and task/project activity history endpoints.
- Notifications endpoints (list, mark one read, mark all read) and dashboard summary endpoint.
- Real-time SignalR hub (`/hubs/taskflow`) for task and notification events.
- EF Core SQL Server persistence, entity configurations, and `InitialCreate` migration.
- Identity role seeding for `Admin`, `ProjectManager`, and `TeamMember` at API startup.
- Angular 22 client with feature areas for auth, dashboard, projects, kanban board, tasks, team, and notifications.
- Backend unit/integration test projects and Angular/Vitest client test setup.
- Repository documentation for architecture, deployment, and database design.
