# Contributing to TaskFlow

Thanks for your interest in improving TaskFlow. This document covers the basic workflow for contributing.

## Before You Start

- Read the [README](README.md) for local setup and project structure.
- Check existing issues and pull requests before starting work to avoid duplication.
- For security issues, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Local Setup

1. Start SQL Server with Docker Compose:

   ```powershell
   docker compose up -d
   ```

2. Configure API settings (connection string and JWT values) using .NET user-secrets or environment variables. Do not commit secrets or local `appsettings.Development.json` values.

3. Apply migrations:

   ```powershell
   dotnet ef database update --project src/TaskFlow.Infrastructure --startup-project src/TaskFlow.API
   ```

4. Run the API:

   ```powershell
   dotnet run --project src/TaskFlow.API
   ```

5. Run the frontend:

   ```powershell
   cd client
   npm install
   npm start
   ```

## Making Changes

- Keep changes focused and scoped to the problem being solved.
- Follow existing project structure and conventions.
- Do not include unrelated refactors, generated noise, or secrets.
- Update documentation when behavior, setup, or configuration changes.

## Validation

Run relevant checks before opening a pull request.

Backend:

```powershell
dotnet test TaskFlow.sln
```

Frontend (from `client/`):

```powershell
npm test
```

If you cannot run a check, note what was not run and why in the pull request.

## Pull Requests

- Use a clear title and describe the problem, approach, and validation performed.
- Include screenshots for UI changes when practical.
- Link the related issue if one exists.
- Be ready to revise based on review feedback.
