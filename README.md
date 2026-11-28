# OnboardFlow – React MVP

A responsive customer onboarding management prototype built with React + Vite.

## Requirements
- Node.js (LTS recommended)
- VS Code
- A terminal (PowerShell or Command Prompt)

## Run on Windows
1. Extract the ZIP file.
2. Open the extracted `onboardflow` folder in VS Code.
3. Open Terminal → New Terminal.
4. Run:

```bash
npm install
npm run dev
```

5. Open the local URL printed by Vite (usually http://localhost:5173).

## Features
- Overview dashboard and summary metrics
- Customer list and add-customer form
- Create and edit onboarding projects
- Project task checklist
- Add and delete tasks; update task status
- Search projects, customers and tasks
- Progress calculated from completed tasks
- Local persistence using browser localStorage

## Demo data
The app starts with sample customers, projects and tasks. Data is stored in the browser's localStorage. Use the same browser to see it after refresh.

## Current limitations
- No authentication or multi-user access
- No Supabase database yet
- No Claude or MCP integration yet
- No email notifications
- Sample data is fictional

## Suggested next milestones
1. Verify CRUD flows and refresh persistence.
2. Add Supabase schema and Row Level Security.
3. Move database access behind a secure backend or carefully configured policies.
4. Build a remote MCP server exposing validated project/task tools.
5. Deploy the frontend and MCP server, then test Claude end-to-end.
